
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import sqlite3


app = FastAPI(title="BizFlow Business Management API")

# React frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE = "bizflow.db"


# ---------------- DATABASE ----------------

def get_connection():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def create_tables():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS products (
            product_id TEXT PRIMARY KEY,
            product_name TEXT NOT NULL,
            category TEXT NOT NULL,
            quantity INTEGER NOT NULL CHECK(quantity >= 0),
            price REAL NOT NULL CHECK(price >= 0),
            reorder_level INTEGER NOT NULL CHECK(reorder_level >= 0)
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS sales (
            sale_id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id TEXT NOT NULL,
            product_name TEXT NOT NULL,
            quantity_sold INTEGER NOT NULL,
            unit_price REAL NOT NULL,
            total_amount REAL NOT NULL,
            sale_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.commit()
    connection.close()


create_tables()


# ---------------- DATA MODELS ----------------

class Product(BaseModel):
    product_id: str
    product_name: str
    category: str
    quantity: int = Field(ge=0)
    price: float = Field(ge=0)
    reorder_level: int = Field(ge=0)


class Sale(BaseModel):
    product_id: str
    quantity_sold: int = Field(gt=0)


# ---------------- HOME ----------------

@app.get("/")
def home():
    return {
        "message": "Welcome to BizFlow API",
        "status": "Running"
    }


# ---------------- INVENTORY APIs ----------------

@app.get("/products")
def get_products():
    connection = get_connection()

    products = connection.execute(
        "SELECT * FROM products ORDER BY product_id"
    ).fetchall()

    connection.close()

    return [dict(product) for product in products]


@app.post("/products")
def add_product(product: Product):
    connection = get_connection()

    try:
        connection.execute("""
            INSERT INTO products
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            product.product_id,
            product.product_name,
            product.category,
            product.quantity,
            product.price,
            product.reorder_level
        ))

        connection.commit()

        return {"message": "Product added successfully"}

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=400,
            detail="Product ID already exists or product data is invalid"
        )

    finally:
        connection.close()


@app.put("/products/{product_id}")
def update_product(product_id: str, product: Product):
    if product.product_id != product_id:
        raise HTTPException(
            status_code=400,
            detail="Product ID in URL and request must match"
        )

    connection = get_connection()

    cursor = connection.execute("""
        UPDATE products
        SET product_name = ?,
            category = ?,
            quantity = ?,
            price = ?,
            reorder_level = ?
        WHERE product_id = ?
    """, (
        product.product_name,
        product.category,
        product.quantity,
        product.price,
        product.reorder_level,
        product_id
    ))

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Product not found")

    return {"message": "Product updated successfully"}


@app.delete("/products/{product_id}")
def delete_product(product_id: str):
    connection = get_connection()

    cursor = connection.execute(
        "DELETE FROM products WHERE product_id = ?",
        (product_id,)
    )

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Product not found")

    return {"message": "Product deleted successfully"}


# ---------------- SALES APIs ----------------

@app.post("/sales")
def record_sale(sale: Sale):
    connection = get_connection()

    try:
        # Find product
        product = connection.execute(
            "SELECT * FROM products WHERE product_id = ?",
            (sale.product_id,)
        ).fetchone()

        if product is None:
            raise HTTPException(
                status_code=404,
                detail="Product not found"
            )

        # Check stock availability
        if product["quantity"] < sale.quantity_sold:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock. Available quantity: {product['quantity']}"
            )

        # Calculate total amount
        unit_price = product["price"]
        total_amount = unit_price * sale.quantity_sold

        # Deduct inventory stock
        connection.execute("""
            UPDATE products
            SET quantity = quantity - ?
            WHERE product_id = ?
        """, (sale.quantity_sold, sale.product_id))

        # Save sales record
        cursor = connection.execute("""
            INSERT INTO sales (
                product_id,
                product_name,
                quantity_sold,
                unit_price,
                total_amount
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            sale.product_id,
            product["product_name"],
            sale.quantity_sold,
            unit_price,
            total_amount
        ))

        sale_id = cursor.lastrowid

        connection.commit()

        return {
            "message": "Sale recorded successfully",
            "sale_id": sale_id,
            "product_name": product["product_name"],
            "quantity_sold": sale.quantity_sold,
            "total_amount": round(total_amount, 2),
            "remaining_stock": product["quantity"] - sale.quantity_sold
        }

    except HTTPException:
        connection.rollback()
        raise

    except Exception:
        connection.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to record sale"
        )

    finally:
        connection.close()


@app.get("/sales")
def get_sales():
    connection = get_connection()

    sales = connection.execute("""
        SELECT * FROM sales
        ORDER BY sale_id DESC
    """).fetchall()

    connection.close()

    return [dict(sale) for sale in sales]


@app.get("/sales/summary")
def sales_summary():
    connection = get_connection()

    summary = connection.execute("""
        SELECT
            COUNT(*) AS total_transactions,
            COALESCE(SUM(quantity_sold), 0) AS total_items_sold,
            COALESCE(SUM(total_amount), 0) AS total_revenue
        FROM sales
    """).fetchone()

    connection.close()

    return dict(summary)


# ---------------- DASHBOARD SUMMARY ----------------

@app.get("/dashboard/summary")
def dashboard_summary():
    connection = get_connection()

    product_count = connection.execute(
        "SELECT COUNT(*) FROM products"
    ).fetchone()[0]

    total_units = connection.execute(
        "SELECT COALESCE(SUM(quantity), 0) FROM products"
    ).fetchone()[0]

    low_stock = connection.execute("""
        SELECT COUNT(*) FROM products
        WHERE quantity <= reorder_level
    """).fetchone()[0]

    total_sales = connection.execute("""
        SELECT COALESCE(SUM(total_amount), 0) FROM sales
    """).fetchone()[0]

    connection.close()

    return {
        "total_products": product_count,
        "total_units": total_units,
        "low_stock_items": low_stock,
        "total_sales": round(total_sales, 2)
    }
from document_routes import router as document_router

app.include_router(document_router)
from ai_routes import router as ai_router
app.include_router(ai_router)
from business_analyst_routes import router as business_analyst_router
app.include_router(business_analyst_router)
