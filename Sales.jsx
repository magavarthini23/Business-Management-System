
import { useEffect, useState } from 'react'
import './Sales.css'

const API_URL = 'http://127.0.0.1:8001'

function Sales() {
  const [products, setProducts] = useState([])
  const [sales, setSales] = useState([])
  const [summary, setSummary] = useState({
    total_transactions: 0,
    total_items_sold: 0,
    total_revenue: 0
  })

  const [productId, setProductId] = useState('')
  const [quantitySold, setQuantitySold] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadSalesData() {
    try {
      const [productResponse, salesResponse, summaryResponse] =
        await Promise.all([
          fetch(`${API_URL}/products`),
          fetch(`${API_URL}/sales`),
          fetch(`${API_URL}/sales/summary`)
        ])

      if (!productResponse.ok || !salesResponse.ok || !summaryResponse.ok) {
        throw new Error('Unable to load sales data')
      }

      const productData = await productResponse.json()
      const salesData = await salesResponse.json()
      const summaryData = await summaryResponse.json()

      setProducts(productData)
      setSales(salesData)
      setSummary(summaryData)
      setError('')

      // Keep selected product valid
      if (productId && !productData.some(p => p.product_id === productId)) {
        setProductId('')
      }
    } catch (error) {
      setError('Unable to connect to FastAPI. Check whether the backend is running.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSalesData()
  }, [])

  const selectedProduct = products.find(
    product => product.product_id === productId
  )

  const totalAmount = selectedProduct && quantitySold
    ? selectedProduct.price * Number(quantitySold)
    : 0

  async function recordSale(event) {
    event.preventDefault()

    if (!selectedProduct) {
      alert('Please select a product')
      return
    }

    if (!Number.isInteger(Number(quantitySold)) || Number(quantitySold) <= 0) {
      alert('Enter a valid whole number of items')
      return
    }

    if (Number(quantitySold) > selectedProduct.quantity) {
      alert(`Only ${selectedProduct.quantity} units are available`)
      return
    }

    try {
      const response = await fetch(`${API_URL}/sales`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          product_id: productId,
          quantity_sold: Number(quantitySold)
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.detail || 'Unable to record sale')
      }

      alert(
        `Sale recorded successfully!\nTotal: ₹${result.total_amount.toLocaleString('en-IN')}\nRemaining stock: ${result.remaining_stock}`
      )

      setProductId('')
      setQuantitySold('')
      await loadSalesData()

    } catch (error) {
      alert(error.message)
    }
  }

  return (
    <div className="sales-page">

      <div className="sales-heading">
        <div>
          <h1>Sales Management</h1>
          <p>Record sales, track revenue and monitor transactions.</p>
        </div>
        <span className="sales-tag">Sales Operations</span>
      </div>

      <div className="sales-summary-grid">
        <div className="sales-summary-card">
          <span>Total Revenue</span>
          <h2>₹{Number(summary.total_revenue).toLocaleString('en-IN')}</h2>
        </div>

        <div className="sales-summary-card">
          <span>Total Transactions</span>
          <h2>{summary.total_transactions}</h2>
        </div>

        <div className="sales-summary-card">
          <span>Items Sold</span>
          <h2>{summary.total_items_sold}</h2>
        </div>
      </div>

      <section className="sales-form-card">
        <div className="sales-section-heading">
          <div>
            <h2>Record New Sale</h2>
            <p>Select a product and enter the quantity sold.</p>
          </div>
          <span className="sales-form-icon">₹</span>
        </div>

        <form onSubmit={recordSale}>
          <div className="sales-form-grid">

            <div className="sales-field">
              <label>Select Product</label>
              <select
                value={productId}
                onChange={event => setProductId(event.target.value)}
                required
              >
                <option value="">Choose a product</option>
                {products.map(product => (
                  <option key={product.product_id} value={product.product_id}>
                    {product.product_name} ({product.product_id})
                  </option>
                ))}
              </select>
            </div>

            <div className="sales-field">
              <label>Available Stock</label>
              <input
                value={selectedProduct ? selectedProduct.quantity : ''}
                placeholder="Select a product"
                readOnly
              />
            </div>

            <div className="sales-field">
              <label>Quantity Sold</label>
              <input
                type="number"
                min="1"
                step="1"
                max={selectedProduct?.quantity || undefined}
                value={quantitySold}
                onChange={event => setQuantitySold(event.target.value)}
                placeholder="Enter quantity"
                required
              />
            </div>

            <div className="sales-field">
              <label>Unit Price</label>
              <input
                value={selectedProduct
                  ? `₹${selectedProduct.price.toLocaleString('en-IN')}`
                  : ''}
                placeholder="Select a product"
                readOnly
              />
            </div>

          </div>

          <div className="sales-total-box">
            <span>Estimated Sale Amount</span>
            <h2>₹{totalAmount.toLocaleString('en-IN')}</h2>
          </div>

          <div className="sales-form-actions">
            <button
              type="submit"
              className="record-sale-btn"
              disabled={!products.some(p => p.quantity > 0)}
            >
              + Record Sale
            </button>
          </div>
        </form>
      </section>

      <section className="sales-table-card">
        <div className="sales-section-heading">
          <div>
            <h2>Sales History</h2>
            <p>Review all recorded business transactions.</p>
          </div>
          <span className="sales-count">{sales.length} Transactions</span>
        </div>

        {error && <p className="sales-error">{error}</p>}

        <div className="sales-table-wrapper">
          <table className="sales-table">
            <thead>
              <tr>
                <th>Sale ID</th>
                <th>Product ID</th>
                <th>Product Name</th>
                <th>Quantity Sold</th>
                <th>Unit Price</th>
                <th>Total Amount</th>
                <th>Sale Date</th>
              </tr>
            </thead>

            <tbody>
              {sales.map(sale => (
                <tr key={sale.sale_id}>
                  <td>#{sale.sale_id}</td>
                  <td>{sale.product_id}</td>
                  <td className="sales-product-name">{sale.product_name}</td>
                  <td>{sale.quantity_sold}</td>
                  <td>₹{sale.unit_price.toLocaleString('en-IN')}</td>
                  <td className="sales-amount">
                    ₹{sale.total_amount.toLocaleString('en-IN')}
                  </td>
                  <td>{new Date(sale.sale_date + 'Z').toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading && (
            <p className="sales-empty">Loading sales records...</p>
          )}

          {!loading && sales.length === 0 && !error && (
            <div className="sales-empty">
              <h3>No Sales Recorded Yet</h3>
              <p>Your completed transactions will appear here.</p>
            </div>
          )}
        </div>
      </section>

    </div>
  )
}

export default Sales
