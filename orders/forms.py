from django import forms
from PIL import Image, UnidentifiedImageError
from .models import PrintOrder

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".xlsx", ".pptx", ".txt"}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
OFFICE_EXTENSIONS = {".docx", ".xlsx", ".pptx"}

class MultipleFileInput(forms.ClearableFileInput):
    allow_multiple_selected = True

class MultipleFileField(forms.FileField):
    widget = MultipleFileInput
    def clean(self, data, initial=None):
        if not data:
            if self.required:
                raise forms.ValidationError("Please select at least one file.")
            return []
        files = data if isinstance(data, (list, tuple)) else [data]
        return [super(MultipleFileField, self).clean(f, initial) for f in files]

class CustomerOrderForm(forms.Form):
    customer_name = forms.CharField(max_length=100, widget=forms.TextInput(attrs={"placeholder": "Your name"}))
    customer_phone = forms.CharField(max_length=20, widget=forms.TextInput(attrs={"placeholder": "10-digit mobile number"}))
    paper_size = forms.ChoiceField(choices=PrintOrder.PAPER_CHOICES)
    print_type = forms.ChoiceField(choices=[("BW", "Black & white"), ("COLOR", "Colour")])
    sides = forms.ChoiceField(choices=[("SINGLE", "Single-sided"), ("DOUBLE", "Double-sided")])
    copies = forms.IntegerField(min_value=1, max_value=500, initial=1, widget=forms.NumberInput(attrs={"min": 1, "max": 500}))
    scanning = forms.BooleanField(required=False)
    lamination = forms.BooleanField(required=False)
    binding = forms.BooleanField(required=False)
    payment_method = forms.ChoiceField(choices=PrintOrder.PAYMENT_CHOICES)
    notes = forms.CharField(max_length=300, required=False, widget=forms.TextInput(attrs={"placeholder": "Optional instructions"}))
    files = MultipleFileField(required=True)

    def clean_customer_phone(self):
        phone = self.cleaned_data["customer_phone"].strip()
        digits = "".join(c for c in phone if c.isdigit())
        if len(digits) < 10 or len(digits) > 13:
            raise forms.ValidationError("Enter a valid mobile number.")
        return phone

    def clean_files(self):
        uploaded = self.cleaned_data["files"]
        if len(uploaded) > 15:
            raise forms.ValidationError("Maximum 15 files per order.")
        for f in uploaded:
            ext = "." + f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
            if ext not in ALLOWED_EXTENSIONS:
                raise forms.ValidationError(f"{f.name}: file type not supported.")
            if f.size <= 0:
                raise forms.ValidationError(f"{f.name}: file is empty.")
            if f.size > 15 * 1024 * 1024:
                raise forms.ValidationError(f"{f.name}: maximum file size is 15 MB.")
            try:
                pos = f.tell() if hasattr(f, "tell") else None
                if hasattr(f, "seek"):
                    f.seek(0)
                if ext == ".pdf":
                    head = f.read(1024)
                    if b"%PDF-" not in head:
                        raise forms.ValidationError(f"{f.name}: invalid PDF file.")
                elif ext in IMAGE_EXTENSIONS:
                    with Image.open(f) as img:
                        img.verify()
                elif ext in OFFICE_EXTENSIONS:
                    head = f.read(4)
                    if not head.startswith(b"PK"):
                        raise forms.ValidationError(f"{f.name}: invalid document file.")
            except forms.ValidationError:
                raise
            except (UnidentifiedImageError, OSError, ValueError):
                raise forms.ValidationError(f"{f.name}: corrupted or invalid file.")
            finally:
                if hasattr(f, "seek"):
                    f.seek(pos if pos is not None else 0)
        return uploaded
