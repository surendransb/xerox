from decimal import Decimal
import secrets, string
from django.db import models
from django.contrib.auth.models import User

def digits(n):
    return "".join(secrets.choice(string.digits) for _ in range(n))

class Shop(models.Model):
    owner = models.OneToOneField(User, on_delete=models.CASCADE, related_name="shop")
    name = models.CharField(max_length=120)
    shop_code = models.CharField(max_length=6, unique=True, editable=False)
    phone = models.CharField(max_length=20, blank=True)
    upi_id = models.CharField(max_length=120, blank=True, help_text="Example: shopname@upi")
    upi_name = models.CharField(max_length=120, blank=True)
    qr_name = models.CharField(max_length=120, blank=True, help_text="Name displayed with the shop QR code")

    # Editable pricing configuration (in ₹)
    price_a4_bw_single = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("2.00"))
    price_a4_bw_double = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("3.00"))
    price_a4_color_single = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("10.00"))
    price_a4_color_double = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("18.00"))
    price_a5_bw_single = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("1.50"))
    price_a5_bw_double = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("2.50"))
    price_a5_color_single = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("6.00"))
    price_a5_color_double = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("10.00"))
    price_a3_printing = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("15.00"))
    price_scanning = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("5.00"))
    price_lamination = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("20.00"))
    price_binding = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("30.00"))

    created_at = models.DateTimeField(auto_now_add=True)

    PRICE_FIELDS = [
        ("price_a4_bw_single", "A4 B&W single"),
        ("price_a4_bw_double", "A4 B&W double"),
        ("price_a4_color_single", "A4 colour single"),
        ("price_a4_color_double", "A4 colour double"),
        ("price_a5_bw_single", "A5 B&W single"),
        ("price_a5_bw_double", "A5 B&W double"),
        ("price_a5_color_single", "A5 colour single"),
        ("price_a5_color_double", "A5 colour double"),
        ("price_a3_printing", "A3 printing"),
        ("price_scanning", "Scanning"),
        ("price_lamination", "Lamination"),
        ("price_binding", "Binding"),
    ]

    def pricing_dict(self):
        return {field: float(getattr(self, field)) for field, _ in self.PRICE_FIELDS}

    def rate_for(self, paper_size, print_type, sides):
        if paper_size == "A3":
            return self.price_a3_printing
        key = f"price_{paper_size.lower()}_{print_type.lower()}_{sides.lower()}"
        return getattr(self, key, Decimal("0.00"))

    def save(self, *args, **kwargs):
        if not self.shop_code:
            while True:
                code = digits(6)
                if not Shop.objects.filter(shop_code=code).exists():
                    self.shop_code = code
                    break
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.shop_code})"

class PrintOrder(models.Model):
    STATUS_CHOICES = [
        ("NEW", "New"), ("IN_PROGRESS", "In progress"),
        ("READY", "Ready for collection"), ("COMPLETED", "Completed"),
    ]
    PAYMENT_CHOICES = [("CASH", "Cash"), ("UPI", "UPI")]
    PAPER_CHOICES = [("A4", "A4"), ("A5", "A5"), ("A3", "A3")]
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="orders")
    order_code = models.CharField(max_length=4, db_index=True)
    customer_name = models.CharField(max_length=100)
    customer_phone = models.CharField(max_length=20)
    paper_size = models.CharField(max_length=5, choices=PAPER_CHOICES, default="A4")
    print_type = models.CharField(max_length=8, choices=[("BW", "Black & white"), ("COLOR", "Colour")], default="BW")
    sides = models.CharField(max_length=10, choices=[("SINGLE", "Single-sided"), ("DOUBLE", "Double-sided")], default="SINGLE")
    copies = models.PositiveIntegerField(default=1)
    scanning = models.BooleanField(default=False)
    lamination = models.BooleanField(default=False)
    binding = models.BooleanField(default=False)

    # Price snapshot at order time so old invoices remain accurate after price edits
    total_pages = models.PositiveIntegerField(default=1)
    sheets_count = models.PositiveIntegerField(default=1)
    has_estimated_pages = models.BooleanField(default=False)
    unit_rate = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("0.00"))
    printing_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    scanning_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    lamination_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    binding_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))

    payment_method = models.CharField(max_length=4, choices=PAYMENT_CHOICES, default="CASH")
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default="NEW")
    notes = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.shop.name} / {self.order_code} / {self.customer_name}"

class OrderFile(models.Model):
    IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

    order = models.ForeignKey(PrintOrder, on_delete=models.CASCADE, related_name="files")
    file = models.FileField(upload_to="customer_uploads/%Y/%m/")
    original_name = models.CharField(max_length=255)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    @property
    def file_ext(self):
        name = self.original_name or self.file.name or ""
        if "." in name:
            return name.rsplit(".", 1)[-1].upper()
        return "FILE"

    @property
    def is_image(self):
        name = (self.original_name or self.file.name or "").lower()
        ext = "." + name.rsplit(".", 1)[-1] if "." in name else ""
        return ext in self.IMAGE_EXTENSIONS

    def __str__(self):
        return self.original_name
