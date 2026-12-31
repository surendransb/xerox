from django import forms
from django.contrib import admin
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from .models import Shop, PrintOrder, OrderFile

PRICE_FIELD_NAMES = tuple(name for name, _ in Shop.PRICE_FIELDS)
PRICE_LABELS = {name: f"{label} (₹)" for name, label in Shop.PRICE_FIELDS}


class ShopAddAdminForm(forms.ModelForm):
    owner_username = forms.CharField(
        max_length=150,
        label="Owner username",
        help_text="Login username for this shop owner.",
    )
    owner_password = forms.CharField(
        widget=forms.PasswordInput(render_value=False),
        label="Owner password",
    )
    owner_password_confirm = forms.CharField(
        widget=forms.PasswordInput(render_value=False),
        label="Confirm password",
    )

    class Meta:
        model = Shop
        fields = ("name", "phone", "upi_id", "upi_name", "qr_name") + PRICE_FIELD_NAMES
        labels = {
            "name": "Shop name",
            "phone": "Shop phone number",
            "upi_id": "UPI ID",
            "upi_name": "UPI name",
            "qr_name": "QR name",
            **PRICE_LABELS,
        }

    def clean_owner_username(self):
        username = self.cleaned_data["owner_username"].strip()
        if not username:
            raise forms.ValidationError("Username is required.")
        if User.objects.filter(username=username).exists():
            raise forms.ValidationError("That username already exists.")
        return username

    def clean(self):
        cleaned = super().clean()
        password = cleaned.get("owner_password")
        confirm = cleaned.get("owner_password_confirm")
        if password and confirm and password != confirm:
            self.add_error("owner_password_confirm", "Passwords do not match.")
        elif password:
            validate_password(password)
        return cleaned


class ShopChangeAdminForm(forms.ModelForm):
    new_owner_password = forms.CharField(
        required=False,
        widget=forms.PasswordInput(render_value=False),
        label="New owner password",
        help_text="Leave blank to keep the current password.",
    )

    class Meta:
        model = Shop
        fields = ("name", "phone", "upi_id", "upi_name", "qr_name") + PRICE_FIELD_NAMES
        labels = {
            "name": "Shop name",
            "phone": "Shop phone number",
            "upi_id": "UPI ID",
            "upi_name": "UPI name",
            "qr_name": "QR name",
            **PRICE_LABELS,
        }

    def clean_new_owner_password(self):
        password = self.cleaned_data.get("new_owner_password")
        if password:
            validate_password(password, user=self.instance.owner)
        return password


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ("name", "shop_code", "qr_name", "owner", "phone", "upi_id")
    search_fields = ("name", "shop_code", "qr_name", "owner__username", "phone")

    def get_form(self, request, obj=None, change=False, **kwargs):
        kwargs["form"] = ShopAddAdminForm if obj is None else ShopChangeAdminForm
        return super().get_form(request, obj, change=change, **kwargs)

    def get_fieldsets(self, request, obj=None):
        if obj is None:
            return (
                ("Shop details", {"fields": ("name", "phone", "upi_id", "upi_name", "qr_name")}),
                ("Owner login", {"fields": ("owner_username", "owner_password", "owner_password_confirm")}),
                ("Pricing (₹)", {"fields": PRICE_FIELD_NAMES}),
            )
        return (
            ("Shop details", {"fields": ("shop_code", "name", "phone", "upi_id", "upi_name", "qr_name", "created_at")}),
            ("Owner login", {"fields": ("owner", "new_owner_password")}),
            ("Pricing (₹)", {"fields": PRICE_FIELD_NAMES}),
        )

    def get_readonly_fields(self, request, obj=None):
        if obj is None:
            return ()
        return ("shop_code", "owner", "created_at")

    def save_model(self, request, obj, form, change):
        if not change:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=form.cleaned_data["owner_username"],
                    password=form.cleaned_data["owner_password"],
                )
                obj.owner = user
                super().save_model(request, obj, form, change)
        else:
            new_password = form.cleaned_data.get("new_owner_password")
            if new_password:
                obj.owner.set_password(new_password)
                obj.owner.save(update_fields=["password"])
            super().save_model(request, obj, form, change)


class OrderFileInline(admin.TabularInline):
    model = OrderFile
    extra = 0


@admin.register(PrintOrder)
class PrintOrderAdmin(admin.ModelAdmin):
    list_display = ("order_code", "shop", "customer_name", "customer_phone", "paper_size", "total_amount", "status", "created_at")
    list_filter = ("status", "payment_method", "paper_size", "shop")
    search_fields = ("order_code", "customer_name", "customer_phone")
    inlines = [OrderFileInline]
