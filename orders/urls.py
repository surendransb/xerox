from django.urls import path
from . import views
urlpatterns = [
    path("", views.owner_login, name="owner_login"),
    path("logout/", views.owner_logout, name="owner_logout"),
    path("dashboard/", views.dashboard, name="dashboard"),
    path("dashboard/orders/", views.orders_list, name="orders_list"),
    path("dashboard/reports/", views.reports, name="reports"),
    path("shop/qr.png", views.shop_qr, name="shop_qr"),
    path("shop/settings/", views.shop_settings, name="shop_settings"),
    path("s/<str:shop_code>/", views.customer_upload, name="customer_upload"),
    path("s/<str:shop_code>/images-to-pdf/", views.convert_images_to_pdf, name="convert_images_to_pdf"),
    path("s/<str:shop_code>/merge-two-images/", views.merge_two_images, name="merge_two_images"),
    path("orders/<int:order_id>/status/", views.update_status, name="update_status"),
    path("orders/<int:order_id>/convert-pdf/", views.convert_order_images_to_pdf, name="convert_order_images_to_pdf"),
    path("orders/<int:order_id>/merge-two-images/", views.merge_order_two_images, name="merge_order_two_images"),
    path("orders/<int:order_id>/invoice/", views.order_invoice, name="order_invoice"),
    path("files/<int:file_id>/", views.download_order_file, name="download_order_file"),
]
