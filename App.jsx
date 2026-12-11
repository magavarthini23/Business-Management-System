
import { useEffect, useState } from 'react'

import Documents from './pages/Documents'
import Analytics from './pages/Analytics'
import AIAssistant from './pages/AIAssistant'
import BusinessDataAnalyst from './pages/BusinessDataAnalyst'

import Inventory from './Inventory'
import Sales from './Sales'

import './App.css'

const API_URL = 'http://127.0.0.1:8001'

// Format currency in Indian Rupees
function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0)
}

// Format date
function formatDate(value) {
  if (!value) return '—'

  const date = new Date(String(value).replace(' ', 'T'))

  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

// ==========================================
// DASHBOARD
// ==========================================

function Dashboard() {
  const [products, setProducts] = useState([])
  const [sales, setSales] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadDashboard() {
    setLoading(true)
    setError('')

    try {
      const [productsResponse, salesResponse] = await Promise.all([
        fetch(`${API_URL}/products`),
        fetch(`${API_URL}/sales`)
      ])

      if (!productsResponse.ok || !salesResponse.ok) {
        throw new Error('Unable to load dashboard data.')
      }

      const productsData = await productsResponse.json()
      const salesData = await salesResponse.json()

      setProducts(Array.isArray(productsData) ? productsData : [])
      setSales(Array.isArray(salesData) ? salesData : [])

    } catch (err) {
      setError(err.message || 'Unable to connect to the backend.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const totalProducts = products.length

  const totalUnits = products.reduce(
    (total, product) => total + Number(product.quantity || 0), 0
  )

  const inventoryValue = products.reduce(
    (total, product) =>
      total + Number(product.quantity || 0) * Number(product.price || 0), 0
  )

  const totalRevenue = sales.reduce(
    (total, sale) => total + Number(sale.total_amount || 0), 0
  )

  const totalTransactions = sales.length

  const averageSale = totalTransactions
    ? totalRevenue / totalTransactions
    : 0

  const lowStockProducts = products.filter(
    product =>
      Number(product.quantity || 0) <=
      Number(product.reorder_level || 0)
  )

  const recentSales = [...sales]
    .sort((a, b) =>
      new Date(String(b.sale_date || '').replace(' ', 'T')) -
      new Date(String(a.sale_date || '').replace(' ', 'T'))
    )
    .slice(0, 5)

  // Last seven days of sales
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - (6 - index))

    const amount = sales.reduce((total, sale) => {
      const saleDate = new Date(
        String(sale.sale_date || '').replace(' ', 'T')
      )

      if (
        !Number.isNaN(saleDate.getTime()) &&
        saleDate.getFullYear() === date.getFullYear() &&
        saleDate.getMonth() === date.getMonth() &&
        saleDate.getDate() === date.getDate()
      ) {
        return total + Number(sale.total_amount || 0)
      }

      return total
    }, 0)

    return {
      label: date.toLocaleDateString('en-IN', { weekday: 'short' }),
      amount
    }
  })

  // SVG line chart calculations
  const chartWidth = 700
  const chartHeight = 220
  const chartPadding = 35

  const maxRevenue = Math.max(
    ...lastSevenDays.map(day => day.amount),
    100
  )

  const chartPoints = lastSevenDays.map((day, index) => ({
    ...day,
    x: chartPadding +
      index * ((chartWidth - chartPadding * 2) / 6),
    y: chartHeight - chartPadding -
      (day.amount / maxRevenue) * (chartHeight - chartPadding * 2)
  }))

  const linePath = chartPoints
    .map((point, index) =>
      `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    )
    .join(' ')

  const areaPath =
    `${linePath} L ${chartPoints[6].x} ${chartHeight - chartPadding}` +
    ` L ${chartPoints[0].x} ${chartHeight - chartPadding} Z`

  // Inventory health
  const healthyProducts = Math.max(
    totalProducts - lowStockProducts.length,
    0
  )

  const lowStockPercentage = totalProducts
    ? (lowStockProducts.length / totalProducts) * 100
    : 0

  const circumference = 2 * Math.PI * 55
  const lowStockLength = circumference * (lowStockPercentage / 100)

  return (
    <section className="dashboard-page">

      <div className="dashboard-heading">
        <div>
          <p className="section-label">BUSINESS INTELLIGENCE</p>
          <h1>Business Overview</h1>
          <p className="dashboard-description">
            Monitor your sales, inventory and business performance.
          </p>
        </div>

        <button
          className="refresh-button"
          onClick={loadDashboard}
          disabled={loading}
        >
          {loading ? 'Loading...' : '↻ Refresh Dashboard'}
        </button>
      </div>

      {error && (
        <div className="dashboard-error">
          {error}
          <p>Make sure your FastAPI backend is running on port 8001.</p>
        </div>
      )}

      {loading ? (
        <div className="dashboard-loading">
          Loading your business analytics...
        </div>
      ) : (
        <>
          {/* KPI CARDS */}
          <div className="dashboard-stats">

            <div className="dashboard-card purple-card">
              <div className="stat-icon">▦</div>
              <p>Total Products</p>
              <h2>{totalProducts.toLocaleString('en-IN')}</h2>
              <span>{totalUnits.toLocaleString('en-IN')} units available</span>
            </div>

            <div className="dashboard-card blue-card">
              <div className="stat-icon">₹</div>
              <p>Total Revenue</p>
              <h2>{formatCurrency(totalRevenue)}</h2>
              <span>Revenue from recorded sales</span>
            </div>

            <div className="dashboard-card green-card">
              <div className="stat-icon">↗</div>
              <p>Total Transactions</p>
              <h2>{totalTransactions.toLocaleString('en-IN')}</h2>
              <span>Completed sales records</span>
            </div>

            <div className="dashboard-card orange-card">
              <div className="stat-icon">!</div>
              <p>Low Stock Items</p>
              <h2>{lowStockProducts.length}</h2>
              <span>Require stock attention</span>
            </div>

            <div className="dashboard-card pink-card">
              <div className="stat-icon">◈</div>
              <p>Inventory Value</p>
              <h2>{formatCurrency(inventoryValue)}</h2>
              <span>Current stock value</span>
            </div>

            <div className="dashboard-card teal-card">
              <div className="stat-icon">₹</div>
              <p>Average Sale</p>
              <h2>{formatCurrency(averageSale)}</h2>
              <span>Average per transaction</span>
            </div>

          </div>

          {/* CHARTS */}
          <div className="dashboard-main-grid">

            <div className="dashboard-panel modern-chart-panel">
              <div className="panel-heading">
                <div>
                  <h3>Revenue Performance</h3>
                  <p>Daily sales revenue for the last seven days</p>
                </div>
                <span className="panel-tag">LAST 7 DAYS</span>
              </div>

              <div className="line-chart-container">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="revenue-line-chart"
                  role="img"
                  aria-label="Sales revenue trend over the last seven days"
                >
                  {[0, 1, 2, 3].map(level => {
                    const y = chartPadding +
                      level * ((chartHeight - chartPadding * 2) / 3)

                    return (
                      <line
                        key={level}
                        x1={chartPadding}
                        y1={y}
                        x2={chartWidth - chartPadding}
                        y2={y}
                        stroke="#eceef5"
                        strokeDasharray="5 5"
                      />
                    )
                  })}

                  <path
                    d={areaPath}
                    fill="url(#revenueGradient)"
                  />

                  <defs>
                    <linearGradient
                      id="revenueGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#7969e8" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#7969e8" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  <path
                    d={linePath}
                    fill="none"
                    stroke="#7161df"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {chartPoints.map((point, index) => (
                    <g key={index}>
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r="6"
                        fill="#ffffff"
                        stroke="#7161df"
                        strokeWidth="3"
                      >
                        <title>
                          {point.label}: {formatCurrency(point.amount)}
                        </title>
                      </circle>

                      <text
                        x={point.x}
                        y={chartHeight - 8}
                        textAnchor="middle"
                        fill="#85899a"
                        fontSize="12"
                      >
                        {point.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="chart-summary">
                <div>
                  <span>7-day revenue</span>
                  <strong>
                    {formatCurrency(
                      lastSevenDays.reduce(
                        (total, day) => total + day.amount, 0
                      )
                    )}
                  </strong>
                </div>
                <div>
                  <span>Best sales day</span>
                  <strong>
                    {lastSevenDays.reduce(
                      (best, day) => day.amount > best.amount ? day : best,
                      lastSevenDays[0]
                    ).label}
                  </strong>
                </div>
              </div>
            </div>

            {/* INVENTORY DONUT */}
            <div className="dashboard-panel inventory-health-panel">
              <div className="panel-heading">
                <div>
                  <h3>Inventory Health</h3>
                  <p>Stock availability overview</p>
                </div>
                <span className="inventory-icon">▦</span>
              </div>

              <div className="donut-chart-area">
                <svg viewBox="0 0 150 150" className="inventory-donut">
                  <circle
                    cx="75"
                    cy="75"
                    r="55"
                    fill="none"
                    stroke="#e7f5ef"
                    strokeWidth="17"
                  />

                  {totalProducts > 0 && (
                    <circle
                      cx="75"
                      cy="75"
                      r="55"
                      fill="none"
                      stroke="#f0a34a"
                      strokeWidth="17"
                      strokeDasharray={`${lowStockLength} ${circumference}`}
                      strokeLinecap="round"
                      transform="rotate(-90 75 75)"
                    />
                  )}

                  <text
                    x="75"
                    y="70"
                    textAnchor="middle"
                    className="donut-number"
                  >
                    {totalProducts}
                  </text>

                  <text
                    x="75"
                    y="89"
                    textAnchor="middle"
                    className="donut-label"
                  >
                    PRODUCTS
                  </text>
                </svg>
              </div>

              <div className="inventory-legend">
                <div>
                  <span className="legend-dot healthy-dot" />
                  <span>Healthy stock</span>
                  <strong>{healthyProducts}</strong>
                </div>

                <div>
                  <span className="legend-dot low-dot" />
                  <span>Low stock</span>
                  <strong>{lowStockProducts.length}</strong>
                </div>
              </div>

              <div className="inventory-value-box">
                <span>Total inventory value</span>
                <strong>{formatCurrency(inventoryValue)}</strong>
              </div>
            </div>

          </div>

          {/* RECENT SALES AND ALERTS */}
          <div className="dashboard-bottom-grid">

            <div className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <h3>Recent Transactions</h3>
                  <p>Your latest five sales records</p>
                </div>
                <span className="panel-tag">SALES</span>
              </div>

              {recentSales.length === 0 ? (
                <p className="empty-message">No sales transactions yet.</p>
              ) : (
                <div className="dashboard-table-wrapper">
                  <table className="dashboard-table">
                    <thead>
                      <tr>
                        <th>PRODUCT</th>
                        <th>QUANTITY</th>
                        <th>AMOUNT</th>
                        <th>DATE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentSales.map((sale, index) => (
                        <tr key={sale.sale_id ?? index}>
                          <td>
                            <strong>{sale.product_name}</strong>
                            <small>{sale.product_id}</small>
                          </td>
                          <td>{sale.quantity_sold}</td>
                          <td className="amount-cell">
                            {formatCurrency(sale.total_amount)}
                          </td>
                          <td>{formatDate(sale.sale_date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <h3>Stock Alerts</h3>
                  <p>Products requiring attention</p>
                </div>
                <span className="alert-count">
                  {lowStockProducts.length}
                </span>
              </div>

              {lowStockProducts.length === 0 ? (
                <p className="empty-message">
                  All products have sufficient stock.
                </p>
              ) : (
                <div className="low-stock-list">
                  {lowStockProducts.slice(0, 6).map((product, index) => (
                    <div className="low-stock-item" key={product.product_id ?? index}>
                      <div>
                        <strong>{product.product_name}</strong>
                        <small>{product.product_id}</small>
                      </div>
                      <div className="stock-status">
                        <strong>{product.quantity} left</strong>
                        <small>Reorder at {product.reorder_level}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          <p className="dashboard-footer">
            Business Management System · Business analytics overview
          </p>
        </>
      )}
    </section>
  )
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {

  const [activePage, setActivePage] = useState('Dashboard')

  const menuItems = [
    'Dashboard',
    'Documents',
    'Inventory',
    'Sales',
    'Analytics',
    'Business Data Analyst',
    'AI Assistant'
  ]

  return (

    <div className="app-container">

      {/* Sidebar */}

      <aside className="sidebar">

        <div className="brand-area">
          <h2 className="logo">
            Business
          </h2>

          <p className="logo-subtitle">
            Management System
          </p>
        </div>

        <p className="menu-label">
          MAIN MENU
        </p>

        <nav className="sidebar-nav">

          {menuItems.map(item => (

            <button
              key={item}
              className={`nav-item ${
                activePage === item ? 'active' : ''
              }`}
              onClick={() => setActivePage(item)}
            >

              <span className="nav-indicator">

                {item === 'Dashboard' && '⌂'}
                {item === 'Documents' && '▤'}
                {item === 'Inventory' && '▦'}
                {item === 'Sales' && '↗'}
                {item === 'Analytics' && '▥'}
                {item === 'Business Data Analyst' && '▤'}
                {item === 'AI Assistant' && '✧'}

              </span>

              {item}

            </button>

          ))}

        </nav>

        {/* Sidebar profile */}

        <div className="sidebar-bottom">

          <div className="sidebar-profile">

            <div className="profile-avatar">
              B
            </div>

            <div>
              <strong>Business</strong>

              <small>
                Management System
              </small>
            </div>

          </div>

        </div>

      </aside>

      {/* Main content */}

      <main className="main-content">

        {/* Topbar */}

        <header className="topbar">

          <div>
            <span className="topbar-caption">
              BUSINESS WORKSPACE
            </span>

            <h2>
              {activePage}
            </h2>
          </div>

          <div className="topbar-status">
            <span className="status-dot" />

            System Workspace
          </div>

        </header>

        {/* Page components */}

        {activePage === 'Dashboard' && <Dashboard />}

        {activePage === 'Documents' && <Documents />}

        {activePage === 'Inventory' && <Inventory />}

        {activePage === 'Sales' && <Sales />}

        {activePage === 'Analytics' && <Analytics />}

        {activePage === 'Business Data Analyst' && <BusinessDataAnalyst />}

        {activePage === 'AI Assistant' && <AIAssistant />}

      </main>

    </div>

  )
}

export default App
