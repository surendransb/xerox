from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import io, math, mimetypes, secrets, string
import qrcode
from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.paginator import Paginator
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.http import FileResponse, Http404, HttpResponse, HttpResponseForbidden, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST
from .forms import CustomerOrderForm
from .models import Shop, PrintOrder, OrderFile
from .pdf_utils import (
    ALLOWED_IMAGE_EXTENSIONS,
    count_pdf_pages_from_file,
    images_to_pdf_bytes,
    merge_two_images_one_page_jpg_bytes,
    merge_two_images_one_page_pdf_bytes,
)

def make_code():
    return "".join(secrets.choice(string.digits) for _ in range(4))

def shop_for_user(user):
    return Shop.objects.filter(owner=user).first()

def _quantize_money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def _safe_redirect_back(request, fallback="dashboard"):
    next_url = request.POST.get("next") or request.META.get("HTTP_REFERER") or ""
    if next_url and url_has_allowed_host_and_scheme(next_url, allowed_hosts={request.get_host()}, require_https=request.is_secure()):
        return redirect(next_url)
    return redirect(fallback)

def _require_owner_shop(request):
    shop = shop_for_user(request.user)
    if shop is None:
        if request.user.is_staff:
            messages.info(request, "Create a shop with owner login below.")
            return None, redirect("admin:orders_shop_add")
        logout(request)
        messages.error(request, "No shop is assigned to this account. Contact the administrator.")
        return None, redirect("owner_login")
    return shop, None

def _parse_iso_date(val):
    if not val:
        return None
    try:
        return datetime.strptime(val.strip(), "%Y-%m-%d").date()
    except ValueError:
        return None

def _filter_orders_queryset(shop, request, default_days=None):
    qs = shop.orders.all()
    q = request.GET.get("q", "").strip()
    status = request.GET.get("status", "").strip()
    date_from_raw = request.GET.get("date_from", "").strip()
    date_to_raw = request.GET.get("date_to", "").strip()
    date_from = _parse_iso_date(date_from_raw)
    date_to = _parse_iso_date(date_to_raw)

    if default_days is not None and not date_from_raw and not date_to_raw and request.GET.get("all") != "1":
        today = timezone.localdate()
        date_from = today - timedelta(days=default_days - 1)
        date_to = today
        date_from_raw = date_from.isoformat()
        date_to_raw = date_to.isoformat()

    if q:
        clean_code = q.lstrip("#")
        qs = qs.filter(
            Q(order_code__icontains=clean_code)
            | Q(customer_name__icontains=q)
            | Q(customer_phone__icontains=q)
        )
    if status in dict(PrintOrder.STATUS_CHOICES):
        qs = qs.filter(status=status)
    else:
        status = ""
    if date_from:
        qs = qs.filter(created_at__date__gte=date_from)
    if date_to:
        qs = qs.filter(created_at__date__lte=date_to)

    return qs, {
        "q": q,
        "status": status,
        "date_from": date_from_raw,
        "date_to": date_to_raw,
        "date_from_obj": date_from,
        "date_to_obj": date_to,
    }

PER_PAGE_OPTIONS = (5, 10, 20, 50)

def _paginate_items(request, items_or_qs, default_per_page=10, page_param="page", size_param="per_page"):
    raw_size = request.GET.get(size_param, "").strip()
    try:
        per_page = int(raw_size)
    except ValueError:
        per_page = default_per_page
    if per_page not in PER_PAGE_OPTIONS:
        per_page = default_per_page

    paginator = Paginator(items_or_qs, per_page)
    page_obj = paginator.get_page(request.GET.get(page_param))
    page_range = paginator.get_elided_page_range(page_obj.number, on_each_side=1, on_ends=1)

    query_dict = request.GET.copy()
    query_dict.pop(page_param, None)
    base_query = query_dict.urlencode()

    preserve_params = [
        (k, v)
        for k, vals in request.GET.lists()
        if k not in (page_param, size_param)
        for v in vals
        if v != ""
    ]
    return {
        "page_obj": page_obj,
        "page_range": page_range,
        "base_query": base_query,
        "per_page": per_page,
        "per_page_options": PER_PAGE_OPTIONS,
        "preserve_params": preserve_params,
        "page_param": page_param,
        "size_param": size_param,
    }

def _estimate_total_pages(uploaded_files):
    total_pages = 0
    has_estimated = False
    for f in uploaded_files:
        ext = "." + f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
        if ext in ALLOWED_IMAGE_EXTENSIONS:
            total_pages += 1
        elif ext == ".pdf":
            pages, estimated = count_pdf_pages_from_file(f)
            total_pages += max(1, pages)
            if estimated:
                has_estimated = True
        else:
            total_pages += 1
            has_estimated = True
    return max(1, total_pages), has_estimated

def _calculate_order_pricing(shop, uploaded_files, paper_size, print_type, sides, copies, scanning, lamination, binding):
    total_pages, has_estimated = _estimate_total_pages(uploaded_files)
    sheets_count = math.ceil(total_pages / 2) if sides == "DOUBLE" else total_pages
    unit_rate = _quantize_money(shop.rate_for(paper_size, print_type, sides))
    printing_cost = _quantize_money(unit_rate * sheets_count * copies)
    scanning_cost = _quantize_money(shop.price_scanning * total_pages) if scanning else Decimal("0.00")
    lamination_cost = _quantize_money(shop.price_lamination * copies) if lamination else Decimal("0.00")
    binding_cost = _quantize_money(shop.price_binding * copies) if binding else Decimal("0.00")
    total_amount = _quantize_money(printing_cost + scanning_cost + lamination_cost + binding_cost)
    return {
        "total_pages": total_pages,
        "sheets_count": sheets_count,
        "has_estimated_pages": has_estimated,
        "unit_rate": unit_rate,
        "printing_cost": printing_cost,
        "scanning_cost": scanning_cost,
        "lamination_cost": lamination_cost,
        "binding_cost": binding_cost,
        "total_amount": total_amount,
    }

def _build_last_7_days_analytics(shop):
    today = timezone.localdate()
    start_date = today - timedelta(days=6)
    days = [start_date + timedelta(days=i) for i in range(7)]
    daily_qs = (
        shop.orders.filter(created_at__date__gte=start_date, created_at__date__lte=today)
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(
            order_count=Count("id"),
            amount=Sum("total_amount"),
            copies=Sum("copies"),
        )
    )
    by_day = {row["day"]: row for row in daily_qs}

    chart_days = []
    max_amount = Decimal("0.00")
    max_copies = 0
    week_orders = 0
    week_amount = Decimal("0.00")
    week_copies = 0

    for d in days:
        row = by_day.get(d, {})
        count = int(row.get("order_count") or 0)
        amt = _quantize_money(row.get("amount") or Decimal("0.00"))
        copies = int(row.get("copies") or 0)
        week_orders += count
        week_amount += amt
        week_copies += copies
        if amt > max_amount:
            max_amount = amt
        if copies > max_copies:
            max_copies = copies
        chart_days.append({
            "date": d.isoformat(),
            "label": d.strftime("%a"),
            "short_date": d.strftime("%d %b"),
            "orders": count,
            "amount": float(amt),
            "amount_display": str(amt),
            "copies": copies,
            "is_today": d == today,
        })

    today_row = by_day.get(today, {})
    today_amount = _quantize_money(today_row.get("amount") or Decimal("0.00"))
    today_orders = int(today_row.get("order_count") or 0)
    today_copies = int(today_row.get("copies") or 0)

    all_totals = shop.orders.aggregate(total_copies=Sum("copies"), total_amount=Sum("total_amount"), total_orders=Count("id"))
    total_copies_all = int(all_totals["total_copies"] or 0)
    total_amount_all = _quantize_money(all_totals["total_amount"] or Decimal("0.00"))
    total_orders_all = int(all_totals["total_orders"] or 0)

    counts = {key: shop.orders.filter(status=key).count() for key in ["NEW", "IN_PROGRESS", "READY", "COMPLETED"]}

    return {
        "chart_days": chart_days,
        "max_amount": float(max_amount) if max_amount > 0 else 1.0,
        "max_copies": max_copies if max_copies > 0 else 1,
        "today_amount": today_amount,
        "today_orders": today_orders,
        "today_copies": today_copies,
        "week_orders": week_orders,
        "week_amount": _quantize_money(week_amount),
        "week_copies": week_copies,
        "total_copies_all": total_copies_all,
        "total_amount_all": total_amount_all,
        "total_orders_all": total_orders_all,
        "counts": counts,
    }

def _client_ip(request):
    xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "unknown")

def owner_login(request):
    if request.user.is_authenticated:
        return redirect("dashboard")
    if request.method == "POST":
        username = request.POST.get("username", "").strip()
        password = request.POST.get("password", "")
        lock_key = f"login_fail:{_client_ip(request)}:{username.lower()}"
        attempts = cache.get(lock_key, 0)
        if attempts >= 8:
            messages.error(request, "Too many failed login attempts. Please wait 5 minutes and try again.")
            return render(request, "orders/login.html", status=429)
        user = authenticate(request, username=username, password=password)
        if user:
            cache.delete(lock_key)
            login(request, user)
            return redirect("dashboard")
        cache.set(lock_key, attempts + 1, timeout=300)
        messages.error(request, "Invalid username or password.")
    return render(request, "orders/login.html")

def owner_logout(request):
    logout(request)
    return redirect("owner_login")

@login_required
def dashboard(request):
    shop, resp = _require_owner_shop(request)
    if resp:
        return resp
    analytics = _build_last_7_days_analytics(shop)
    recent_pg = _paginate_items(
        request, shop.orders.prefetch_related("files"), default_per_page=10, page_param="page", size_param="per_page"
    )
    customer_url = request.build_absolute_uri(reverse("customer_upload", args=[shop.shop_code]))
    dashboard_payload = {
        "days": analytics["chart_days"],
        "max_amount": analytics["max_amount"],
        "max_copies": analytics["max_copies"],
        "counts": analytics["counts"],
    }
    return render(request, "orders/dashboard.html", {
        "shop": shop,
        "active_nav": "dashboard",
        "counts": analytics["counts"],
        "today_amount": analytics["today_amount"],
        "today_orders": analytics["today_orders"],
        "today_copies": analytics["today_copies"],
        "week_orders": analytics["week_orders"],
        "week_amount": analytics["week_amount"],
        "week_copies": analytics["week_copies"],
        "total_copies_all": analytics["total_copies_all"],
        "total_amount_all": analytics["total_amount_all"],
        "total_orders_all": analytics["total_orders_all"],
        "chart_days": analytics["chart_days"],
        "dashboard_payload": dashboard_payload,
        "recent_orders": recent_pg["page_obj"],
        "recent_pg": recent_pg,
        "customer_url": customer_url,
    })

@login_required
def orders_list(request):
    shop, resp = _require_owner_shop(request)
    if resp:
        return resp
    qs, filters = _filter_orders_queryset(shop, request)
    summary_agg = qs.aggregate(total_count=Count("id"), total_amount=Sum("total_amount"))
    orders_pg = _paginate_items(
        request, qs.prefetch_related("files"), default_per_page=10, page_param="page", size_param="per_page"
    )
    orders = list(orders_pg["page_obj"].object_list)
    for order in orders:
        order.image_count = sum(1 for f in order.files.all() if f.is_image)
    counts = {key: shop.orders.filter(status=key).count() for key in ["NEW", "IN_PROGRESS", "READY", "COMPLETED"]}
    today = timezone.localdate()
    return render(request, "orders/orders_list.html", {
        "shop": shop,
        "active_nav": "orders",
        "orders": orders,
        "orders_pg": orders_pg,
        "counts": counts,
        "filters": filters,
        "status_choices": PrintOrder.STATUS_CHOICES,
        "total_filtered_count": int(summary_agg["total_count"] or 0),
        "total_filtered_amount": _quantize_money(summary_agg["total_amount"] or Decimal("0.00")),
        "today_str": today.isoformat(),
        "week_start_str": (today - timedelta(days=6)).isoformat(),
    })

@login_required
def reports(request):
    shop, resp = _require_owner_shop(request)
    if resp:
        return resp
    qs, filters = _filter_orders_queryset(shop, request)
    totals = qs.aggregate(
        total_orders=Count("id"),
        total_amount=Sum("total_amount"),
        total_copies=Sum("copies"),
        completed_orders=Count("id", filter=Q(status="COMPLETED")),
    )
    daily_rows = list(
        qs.annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(
            orders_count=Count("id"),
            copies_count=Sum("copies"),
            amount_sum=Sum("total_amount"),
            completed_count=Count("id", filter=Q(status="COMPLETED")),
        )
        .order_by("-day")
    )
    max_day_amount = max((float(r["amount_sum"] or 0) for r in daily_rows), default=0.0) or 1.0
    for r in daily_rows:
        amt = _quantize_money(r["amount_sum"] or Decimal("0.00"))
        r["amount_display"] = amt
        r["bar_pct"] = round((float(amt) / max_day_amount) * 100, 1) if max_day_amount > 0 else 0

    daily_pg = _paginate_items(request, daily_rows, default_per_page=10, page_param="day_page", size_param="day_per_page")
    orders_pg = _paginate_items(
        request, qs.prefetch_related("files"), default_per_page=10, page_param="page", size_param="per_page"
    )

    today = timezone.localdate()
    return render(request, "orders/reports.html", {
        "shop": shop,
        "active_nav": "reports",
        "orders": orders_pg["page_obj"],
        "orders_pg": orders_pg,
        "daily_rows": daily_pg["page_obj"],
        "daily_pg": daily_pg,
        "filters": filters,
        "status_choices": PrintOrder.STATUS_CHOICES,
        "total_orders": int(totals["total_orders"] or 0),
        "total_amount": _quantize_money(totals["total_amount"] or Decimal("0.00")),
        "total_copies": int(totals["total_copies"] or 0),
        "completed_orders": int(totals["completed_orders"] or 0),
        "today_str": today.isoformat(),
        "week_start_str": (today - timedelta(days=6)).isoformat(),
        "month_start_str": (today - timedelta(days=29)).isoformat(),
    })

@login_required
def shop_qr(request):
    shop = get_object_or_404(Shop, owner=request.user)
    url = request.build_absolute_uri(reverse("customer_upload", args=[shop.shop_code]))
    img = qrcode.make(url)
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return HttpResponse(buffer.getvalue(), content_type="image/png")

def customer_upload(request, shop_code):
    shop = get_object_or_404(Shop, shop_code=shop_code)
    is_ajax = request.headers.get("X-Requested-With") == "XMLHttpRequest"
    if request.method == "POST":
        form = CustomerOrderForm(request.POST, request.FILES)
        if form.is_valid():
            data = form.cleaned_data
            pricing = _calculate_order_pricing(
                shop=shop,
                uploaded_files=data["files"],
                paper_size=data["paper_size"],
                print_type=data["print_type"],
                sides=data["sides"],
                copies=data["copies"],
                scanning=data["scanning"],
                lamination=data["lamination"],
                binding=data["binding"],
            )
            order = PrintOrder(
                shop=shop,
                customer_name=data["customer_name"],
                customer_phone=data["customer_phone"],
                paper_size=data["paper_size"],
                print_type=data["print_type"],
                sides=data["sides"],
                copies=data["copies"],
                scanning=data["scanning"],
                lamination=data["lamination"],
                binding=data["binding"],
                payment_method=data["payment_method"],
                notes=data["notes"],
                **pricing,
            )
            # Avoid collisions within this shop; four digits are a collection code, not authentication.
            while True:
                code = make_code()
                if not shop.orders.filter(order_code=code, status__in=["NEW", "IN_PROGRESS", "READY"]).exists():
                    order.order_code = code
                    break
            order.save()
            for f in data["files"]:
                OrderFile.objects.create(order=order, file=f, original_name=f.name)
            if is_ajax:
                invoice_html = render_to_string(
                    "orders/partials/submitted_invoice.html",
                    {"shop": shop, "order": order},
                    request=request,
                )
                return JsonResponse({
                    "ok": True,
                    "order_code": order.order_code,
                    "invoice_no": f"QX-{100000 + order.id}",
                    "customer_name": order.customer_name,
                    "total_amount": str(order.total_amount),
                    "invoice_html": invoice_html,
                })
            return render(request, "orders/submitted.html", {"shop": shop, "order": order})
        elif is_ajax:
            err_messages = []
            for field, errs in form.errors.items():
                label = "Form" if field == "__all__" else field.replace("_", " ").capitalize()
                for err in errs:
                    err_messages.append(f"{label}: {err}")
            return JsonResponse({"ok": False, "error": " ".join(err_messages) or "Please check your order details."}, status=400)
    else:
        form = CustomerOrderForm()
    return render(request, "orders/customer_upload.html", {
        "shop": shop,
        "form": form,
        "shop_pricing": shop.pricing_dict(),
    })

@require_POST
def convert_images_to_pdf(request, shop_code):
    get_object_or_404(Shop, shop_code=shop_code)
    uploaded = request.FILES.getlist("images")
    if not uploaded:
        return JsonResponse({"error": "Please select at least one image to convert."}, status=400)
    if len(uploaded) > 15:
        return JsonResponse({"error": "Maximum 15 images can be combined into one PDF."}, status=400)
    for f in uploaded:
        ext = "." + f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            return JsonResponse({"error": f"{f.name}: only JPG, PNG, and WEBP images can be converted to PDF."}, status=400)
        if f.size > 15 * 1024 * 1024:
            return JsonResponse({"error": f"{f.name}: maximum file size is 15 MB."}, status=400)
    try:
        pdf_bytes, page_count = images_to_pdf_bytes(uploaded)
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)

    filename = f"combined-{page_count}-pages.pdf" if page_count > 1 else "combined-image.pdf"
    response = HttpResponse(pdf_bytes, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["X-Page-Count"] = str(page_count)
    return response

@require_POST
def merge_two_images(request, shop_code):
    get_object_or_404(Shop, shop_code=shop_code)
    uploaded = request.FILES.getlist("images")
    if len(uploaded) != 2:
        return JsonResponse({"error": "Please select exactly 2 images (front and back) to merge onto 1 page."}, status=400)
    for f in uploaded:
        ext = "." + f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            return JsonResponse({"error": f"{f.name}: only JPG, PNG, and WEBP images can be merged."}, status=400)
        if f.size > 15 * 1024 * 1024:
            return JsonResponse({"error": f"{f.name}: maximum file size is 15 MB."}, status=400)
    output_fmt = request.POST.get("output", "pdf").strip().lower()
    try:
        if output_fmt == "jpg":
            data = merge_two_images_one_page_jpg_bytes(uploaded[0], uploaded[1])
            response = HttpResponse(data, content_type="image/jpeg")
            response["Content-Disposition"] = 'attachment; filename="front-back-1page.jpg"'
        else:
            data = merge_two_images_one_page_pdf_bytes(uploaded[0], uploaded[1])
            response = HttpResponse(data, content_type="application/pdf")
            response["Content-Disposition"] = 'attachment; filename="front-back-1page.pdf"'
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)

    response["X-Page-Count"] = "1"
    return response

def _get_selected_order_images(request, order):
    raw_ids = request.POST.getlist("file_ids")
    selected_ids = []
    seen = set()
    for val in raw_ids:
        if val.isdigit():
            fid = int(val)
            if fid not in seen:
                seen.add(fid)
                selected_ids.append(fid)
    files_by_id = {f.id: f for f in order.files.filter(id__in=selected_ids)}
    return [files_by_id[fid] for fid in selected_ids if fid in files_by_id and files_by_id[fid].is_image]

@login_required
@require_POST
def convert_order_images_to_pdf(request, order_id):
    shop = get_object_or_404(Shop, owner=request.user)
    order = get_object_or_404(PrintOrder, id=order_id, shop=shop)
    ordered_files = _get_selected_order_images(request, order)

    if not ordered_files:
        messages.error(request, "Please select at least one image checkbox to convert to PDF.")
        return _safe_redirect_back(request, "orders_list")
    if len(ordered_files) > 15:
        messages.error(request, "Maximum 15 images can be combined into one PDF at a time.")
        return _safe_redirect_back(request, "orders_list")

    opened_handles = []
    try:
        for order_file in ordered_files:
            order_file.file.open("rb")
            opened_handles.append(order_file.file)
        pdf_bytes, page_count = images_to_pdf_bytes(opened_handles)
    except ValueError as exc:
        messages.error(request, str(exc))
        return _safe_redirect_back(request, "orders_list")
    except OSError:
        messages.error(request, "One of the selected image files could not be opened on the server.")
        return _safe_redirect_back(request, "orders_list")
    finally:
        for fh in opened_handles:
            try:
                fh.close()
            except Exception:
                pass

    suffix = f"{page_count}pages" if page_count > 1 else "1page"
    base_name = f"combined-{order.order_code}-{suffix}.pdf"
    existing_count = order.files.filter(original_name__startswith=f"combined-{order.order_code}-").count()
    pdf_name = base_name if existing_count == 0 else f"combined-{order.order_code}-{suffix}-{existing_count + 1}.pdf"

    OrderFile.objects.create(
        order=order,
        file=ContentFile(pdf_bytes, name=pdf_name),
        original_name=pdf_name,
    )
    messages.success(request, f"Converted {page_count} image{'s' if page_count != 1 else ''} into {pdf_name} for order #{order.order_code}.")
    return _safe_redirect_back(request, "orders_list")

@login_required
@require_POST
def merge_order_two_images(request, order_id):
    shop = get_object_or_404(Shop, owner=request.user)
    order = get_object_or_404(PrintOrder, id=order_id, shop=shop)
    ordered_files = _get_selected_order_images(request, order)

    if len(ordered_files) != 2:
        messages.error(request, "Select exactly 2 images (front and back) to merge onto 1 page.")
        return _safe_redirect_back(request, "orders_list")

    if request.POST.get("swap") == "1":
        ordered_files = [ordered_files[1], ordered_files[0]]

    output_fmt = request.POST.get("output", "pdf").strip().lower()
    is_jpg = output_fmt == "jpg"
    try:
        ordered_files[0].file.open("rb")
        ordered_files[1].file.open("rb")
        if is_jpg:
            merged_bytes = merge_two_images_one_page_jpg_bytes(ordered_files[0].file, ordered_files[1].file)
        else:
            merged_bytes = merge_two_images_one_page_pdf_bytes(ordered_files[0].file, ordered_files[1].file)
    except ValueError as exc:
        messages.error(request, str(exc))
        return _safe_redirect_back(request, "orders_list")
    except OSError:
        messages.error(request, "One of the selected image files could not be opened on the server.")
        return _safe_redirect_back(request, "orders_list")
    finally:
        for order_file in ordered_files:
            try:
                order_file.file.close()
            except Exception:
                pass

    ext = "jpg" if is_jpg else "pdf"
    existing_count = order.files.filter(original_name__startswith=f"front-back-{order.order_code}").count()
    merged_name = (
        f"front-back-{order.order_code}-1page.{ext}"
        if existing_count == 0
        else f"front-back-{order.order_code}-1page-{existing_count + 1}.{ext}"
    )
    OrderFile.objects.create(
        order=order,
        file=ContentFile(merged_bytes, name=merged_name),
        original_name=merged_name,
    )
    kind = "1-page Up & Down image" if is_jpg else "1-page Up & Down PDF"
    messages.success(request, f"Created {kind} {merged_name} (front & back on 1 paper) for order #{order.order_code}.")
    return _safe_redirect_back(request, "orders_list")

@login_required
def download_order_file(request, file_id):
    shop = get_object_or_404(Shop, owner=request.user)
    order_file = get_object_or_404(OrderFile.objects.select_related("order"), id=file_id, order__shop=shop)
    try:
        fh = order_file.file.open("rb")
    except OSError:
        raise Http404("File not found")
    content_type, _ = mimetypes.guess_type(order_file.original_name or order_file.file.name)
    inline_types = {"application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"}
    as_attachment = content_type not in inline_types
    response = FileResponse(fh, as_attachment=as_attachment, filename=order_file.original_name)
    if content_type:
        response["Content-Type"] = content_type
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, no-store"
    return response

@login_required
def order_invoice(request, order_id):
    shop = get_object_or_404(Shop, owner=request.user)
    order = get_object_or_404(PrintOrder.objects.prefetch_related("files"), id=order_id, shop=shop)
    return render(request, "orders/invoice.html", {"shop": shop, "order": order})

@login_required
@require_POST
def update_status(request, order_id):
    shop = get_object_or_404(Shop, owner=request.user)
    order = get_object_or_404(PrintOrder, id=order_id, shop=shop)
    status = request.POST.get("status")
    if status not in dict(PrintOrder.STATUS_CHOICES):
        return HttpResponseForbidden("Invalid status")
    order.status = status
    order.save(update_fields=["status"])
    messages.success(request, f"Order #{order.order_code} updated to {order.get_status_display()}.")
    return _safe_redirect_back(request, "orders_list")

@login_required
def shop_settings(request):
    shop, resp = _require_owner_shop(request)
    if resp:
        return resp
    if request.method == "POST":
        shop.name = request.POST.get("name", "").strip()[:120]
        shop.phone = request.POST.get("phone", "").strip()[:20]
        shop.upi_id = request.POST.get("upi_id", "").strip()[:120]
        shop.upi_name = request.POST.get("upi_name", "").strip()[:120]
        shop.qr_name = request.POST.get("qr_name", "").strip()[:120]

        errors = []
        for field_name, label in Shop.PRICE_FIELDS:
            raw = request.POST.get(field_name, "").strip()
            if raw == "":
                continue
            try:
                val = Decimal(raw)
                if val < 0 or val > Decimal("99999.99"):
                    errors.append(f"{label}: enter a price between 0 and 99999.99.")
                else:
                    setattr(shop, field_name, _quantize_money(val))
            except (InvalidOperation, ValueError):
                errors.append(f"{label}: enter a valid number.")

        if errors:
            for err in errors:
                messages.error(request, err)
            return render(request, "orders/settings.html", {"shop": shop, "active_nav": "settings"})

        shop.save()
        messages.success(request, "Shop details and prices saved.")
        return redirect("dashboard")
    return render(request, "orders/settings.html", {"shop": shop, "active_nav": "settings"})


# Auto-run simple "hello world" background task every 10 minutes
import os
import sys
import threading
import time

_HELLO_WORLD_STARTED = False


def _hello_world_loop():
    while True:
        print("hello world", flush=True)
        time.sleep(600)  # 10 minutes


def _start_hello_world_scheduler():
    global _HELLO_WORLD_STARTED
    if _HELLO_WORLD_STARTED:
        return
    skip_cmds = {"makemigrations", "migrate", "check", "collectstatic", "shell", "createsuperuser", "test"}
    if any(cmd in sys.argv for cmd in skip_cmds):
        return
    if "runserver" in sys.argv and "--noreload" not in sys.argv and os.environ.get("RUN_MAIN") != "true":
        return
    _HELLO_WORLD_STARTED = True
    threading.Thread(target=_hello_world_loop, daemon=True).start()


_start_hello_world_scheduler()
