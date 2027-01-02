from datetime import timedelta
from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone
from orders.models import OrderFile


class Command(BaseCommand):
    help = "Delete uploaded customer files older than FILE_RETENTION_DAYS."

    def add_arguments(self, parser):
        parser.add_argument(
            "--days",
            type=int,
            default=getattr(settings, "FILE_RETENTION_DAYS", 7),
            help="Retention period in days (default: FILE_RETENTION_DAYS or 7).",
        )

    def handle(self, *args, **options):
        days = max(1, options["days"])
        cutoff = timezone.now() - timedelta(days=days)
        old_files = OrderFile.objects.filter(uploaded_at__lt=cutoff)
        deleted = 0
        for order_file in old_files.iterator():
            if order_file.file:
                order_file.file.delete(save=False)
            order_file.delete()
            deleted += 1
        self.stdout.write(self.style.SUCCESS(f"Deleted {deleted} file(s) older than {days} day(s)."))
