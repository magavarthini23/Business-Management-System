
import { useEffect, useState } from 'react'
import './Inventory.css'

const API_URL = 'http://127.0.0.1:8001'

function Inventory() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [salesRows, setSalesRows] = useState([])
  const [salesFileName, setSalesFileName] = useState('')
  const [forecastDays, setForecastDays] = useState(7)
  const [uploadMessage, setUploadMessage] = useState('')

  const [formData, setFormData] = useState({
    productId: '',
    productName: '',
    category: '',
    quantity: '',
    price: '',
    reorderLevel: ''
  })

  // Get products from FastAPI
  async function fetchProducts() {
    try {
      const response = await fetch(`${API_URL}/products`)

      if (!response.ok) {
        throw new Error('Could not load products')
      }

      const data = await response.json()
      setProducts(data)
      setError('')
    } catch (error) {
      setError('Unable to connect to the backend. Check whether FastAPI is running.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchProducts()
  }, [])

  // Handle input changes
  function handleChange(event) {
    const { name, value } = event.target

    setFormData({
      ...formData,
      [name]: value
    })
  }

  // Add product to SQLite through FastAPI
  async function addProduct(event) {
    event.preventDefault()

    try {
      const response = await fetch(`${API_URL}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          product_id: formData.productId.trim(),
          product_name: formData.productName.trim(),
          category: formData.category.trim(),
          quantity: Number(formData.quantity),
          price: Number(formData.price),
          reorder_level: Number(formData.reorderLevel)
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.detail || 'Unable to add product')
      }

      alert('Product added successfully!')

      setFormData({
        productId: '',
        productName: '',
        category: '',
        quantity: '',
        price: '',
        reorderLevel: ''
      })

      fetchProducts()

    } catch (error) {
      alert(error.message)
    }
  }

  // Delete product from SQLite
  async function deleteProduct(productId) {
    const confirmDelete = window.confirm(
      'Are you sure you want to delete this product?'
    )

    if (!confirmDelete) return

    try {
      const response = await fetch(
        `${API_URL}/products/${encodeURIComponent(productId)}`,
        { method: 'DELETE' }
      )

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.detail || 'Unable to delete product')
      }

      fetchProducts()

    } catch (error) {
      alert(error.message)
    }
  }

  // Parse CSV safely enough for standard exported sales files (including quoted commas).
  function parseCSV(text) {
    const rows = []
    let row = [], cell = '', quoted = false
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], next = text[i + 1]
      if (ch === '"' && quoted && next === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = !quoted
      else if (ch === ',' && !quoted) { row.push(cell.trim()); cell = '' }
      else if ((ch === '\n' || ch === '\r') && !quoted) {
        if (ch === '\r' && next === '\n') i++
        row.push(cell.trim()); if (row.some(value => value !== '')) rows.push(row)
        row = []; cell = ''
      } else cell += ch
    }
    row.push(cell.trim()); if (row.some(value => value !== '')) rows.push(row)
    if (rows.length < 2) throw new Error('The CSV must contain a header row and at least one sales record.')
    const headers = rows[0].map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''))
    const find = names => headers.findIndex(h => names.includes(h))
    const qtyIndex = find(['quantitysold', 'unitssold', 'quantity', 'qty', 'units'])
    const idIndex = find(['productid', 'sku', 'itemid', 'productcode'])
    const nameIndex = find(['productname', 'product', 'item', 'itemname', 'name'])
    const dateIndex = find(['date', 'saledate', 'transactiondate', 'orderdate'])
    if (qtyIndex < 0 || (idIndex < 0 && nameIndex < 0)) {
      throw new Error('CSV needs Product ID or Product Name, plus Quantity Sold / Units Sold columns.')
    }
    return rows.slice(1).map(values => ({
      productId: idIndex >= 0 ? (values[idIndex] || '').trim() : '',
      productName: nameIndex >= 0 ? (values[nameIndex] || '').trim().toLowerCase() : '',
      quantity: Number(String(values[qtyIndex] || '').replace(/[^0-9.-]/g, '')),
      date: dateIndex >= 0 ? values[dateIndex] : ''
    })).filter(item => (item.productId || item.productName) && Number.isFinite(item.quantity) && item.quantity > 0)
  }

  async function handleSalesUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setUploadMessage('')
    try {
      if (!file.name.toLowerCase().endsWith('.csv')) throw new Error('Please upload a CSV file.')
      const parsed = parseCSV(await file.text())
      if (!parsed.length) throw new Error('No valid sales rows were found. Check the quantity values.')
      setSalesRows(parsed)
      setSalesFileName(file.name)
      setUploadMessage(`${parsed.length} sales records loaded successfully.`)
    } catch (err) { setSalesRows([]); setSalesFileName(''); setUploadMessage(err.message) }
    event.target.value = ''
  }

  const lowStockCount = products.filter(
    product => product.quantity <= product.reorder_level
  ).length

  const totalUnits = products.reduce(
    (total, product) => total + product.quantity, 0
  )

  const forecastRows = products.map(product => {
    const matching = salesRows.filter(row =>
      (row.productId && row.productId.toLowerCase() === product.product_id.toLowerCase()) ||
      (!row.productId && row.productName && row.productName === product.product_name.toLowerCase())
    )
    const dated = matching.map(row => Date.parse(row.date)).filter(Number.isFinite)
    const observedDays = dated.length > 1
      ? Math.max(1, Math.ceil((Math.max(...dated) - Math.min(...dated)) / 86400000) + 1)
      : (matching.length ? 1 : 0)
    const sold = matching.reduce((sum, row) => sum + row.quantity, 0)
    const dailyAverage = observedDays ? sold / observedDays : 0
    const predictedDemand = Math.ceil(dailyAverage * forecastDays)
    return { ...product, sold, observedDays, predictedDemand, reorderQty: Math.max(0, predictedDemand - product.quantity), hasHistory: matching.length > 0 }
  })
  const reorderSuggestions = forecastRows.filter(row => row.hasHistory && row.reorderQty > 0)

  return (
    <div className="inventory-page">

      <div className="inventory-heading">
        <div>
          <h1>Inventory Management</h1>
          <p>Manage, monitor and organize your business products.</p>
        </div>
        <span className="inventory-tag">Product Management</span>
      </div>

      <div className="inventory-summary">
        <div className="inventory-summary-card">
          <span>Total Products</span>
          <h2>{products.length}</h2>
        </div>

        <div className="inventory-summary-card">
          <span>Total Units</span>
          <h2>{totalUnits}</h2>
        </div>

        <div className="inventory-summary-card">
          <span>Low Stock Items</span>
          <h2>{lowStockCount}</h2>
        </div>
      </div>

      <section className="inventory-form-card">
        <div className="inventory-section-heading">
          <div>
            <h2>Add New Product</h2>
            <p>Enter the product details below.</p>
          </div>
          <span className="form-icon">＋</span>
        </div>

        <form onSubmit={addProduct}>
          <div className="inventory-form-grid">

            <div className="inventory-field">
              <label>Product ID</label>
              <input name="productId" required placeholder="Example: P002"
                value={formData.productId} onChange={handleChange} />
            </div>

            <div className="inventory-field">
              <label>Product Name</label>
              <input name="productName" required placeholder="Enter product name"
                value={formData.productName} onChange={handleChange} />
            </div>

            <div className="inventory-field">
              <label>Category</label>
              <input name="category" required placeholder="Example: Electronics"
                value={formData.category} onChange={handleChange} />
            </div>

            <div className="inventory-field">
              <label>Available Quantity</label>
              <input type="number" min="0" step="1" required name="quantity"
                placeholder="Enter quantity" value={formData.quantity}
                onChange={handleChange} />
            </div>

            <div className="inventory-field">
              <label>Unit Price (₹)</label>
              <input type="number" min="0" step="0.01" required name="price"
                placeholder="Enter unit price" value={formData.price}
                onChange={handleChange} />
            </div>

            <div className="inventory-field">
              <label>Reorder Level</label>
              <input type="number" min="0" step="1" required name="reorderLevel"
                placeholder="Enter reorder level" value={formData.reorderLevel}
                onChange={handleChange} />
            </div>

          </div>

          <div className="inventory-form-actions">
            <button type="submit" className="add-product-btn">
              + Add Product
            </button>
          </div>
        </form>
      </section>

      <section className="inventory-forecast-card">
        <div className="inventory-section-heading">
          <div><h2>Sales-Based Stock Forecast</h2><p>Upload historical sales to estimate upcoming demand and identify products that may need replenishment.</p></div>
          <span className="forecast-badge">Demand planning</span>
        </div>
        <div className="inventory-upload-row">
          <label className="csv-upload-button">＋ Upload Sales CSV<input type="file" accept=".csv,text/csv" onChange={handleSalesUpload} /></label>
          <span className="upload-file-name">{salesFileName || 'No sales file uploaded'}</span>
          <label className="forecast-select-label">Forecast period
            <select value={forecastDays} onChange={e => setForecastDays(Number(e.target.value))}>
              <option value={7}>Next 7 days</option><option value={30}>Next 30 days</option>
            </select>
          </label>
        </div>
        {uploadMessage && <p className={salesRows.length ? 'inventory-success' : 'inventory-error'}>{uploadMessage}</p>}
        <p className="csv-format-help">Expected columns: Product ID or Product Name, Quantity Sold / Units Sold, and optionally Date. Forecast uses average daily sales across the dates in the uploaded file. Without dates, imported rows are treated as one sales day.</p>
        {salesRows.length > 0 && <>
          <div className="forecast-highlight"><strong>{reorderSuggestions.length}</strong><span>products projected to need replenishment within {forecastDays} days</span></div>
          <div className="inventory-table-wrapper">
            <table className="inventory-table forecast-table"><thead><tr><th>Product</th><th>Current stock</th><th>Historical units sold</th><th>Predicted {forecastDays}-day demand</th><th>Suggested reorder</th><th>Forecast status</th></tr></thead>
              <tbody>{forecastRows.map(row => <tr key={row.product_id}><td className="product-name-cell">{row.product_name}</td><td>{row.quantity}</td><td>{row.hasHistory ? row.sold : 'No matching sales'}</td><td>{row.hasHistory ? row.predictedDemand : '—'}</td><td className={row.reorderQty > 0 ? 'reorder-value' : ''}>{row.hasHistory ? row.reorderQty : '—'}</td><td>{!row.hasHistory ? <span className="stock-status">No history</span> : row.reorderQty > 0 ? <span className="stock-status low">Reorder suggested</span> : <span className="stock-status available">Stock sufficient</span>}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="forecast-disclaimer">Forecast is a simple run-rate estimate from the uploaded sales history, not a machine-learning prediction. Products without matching sales records are not forecast.</p>
        </>}
        {salesRows.length === 0 && <div className="forecast-empty"><strong>Start with your sales history</strong><span>Upload a CSV to calculate 7-day or 30-day demand and suggested reorder quantities.</span></div>}
      </section>

      <section className="inventory-table-card">
        <div className="inventory-section-heading">
          <div>
            <h2>Product Inventory</h2>
            <p>View and manage your available products.</p>
          </div>
          <span className="product-count">{products.length} Products</span>
        </div>

        {error && <p className="inventory-error">{error}</p>}

        <div className="inventory-table-wrapper">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Product ID</th>
                <th>Product Name</th>
                <th>Category</th>
                <th>Available Quantity</th>
                <th>Unit Price</th>
                <th>Reorder Level</th>
                <th>Status / Action</th>
              </tr>
            </thead>

            <tbody>
              {products.map(product => (
                <tr key={product.product_id}>
                  <td>{product.product_id}</td>
                  <td className="product-name-cell">{product.product_name}</td>
                  <td>{product.category}</td>
                  <td>{product.quantity}</td>
                  <td>₹{product.price.toLocaleString('en-IN')}</td>
                  <td>{product.reorder_level}</td>
                  <td>
                    <span className={
                      product.quantity <= product.reorder_level
                        ? 'stock-status low'
                        : 'stock-status available'
                    }>
                      {product.quantity <= product.reorder_level
                        ? 'Low Stock'
                        : 'Available'}
                    </span>

                    <button
                      className="delete-product-btn"
                      onClick={() => deleteProduct(product.product_id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading && <p className="inventory-empty">Loading products...</p>}

          {!loading && products.length === 0 && !error && (
            <div className="inventory-empty">
              <h3>No Products Added Yet</h3>
              <p>Add your first product using the form above.</p>
            </div>
          )}
        </div>
      </section>

    </div>
  )
}

export default Inventory
