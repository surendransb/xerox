import io
import re
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

# A4 dimensions at 150 DPI (crisp for Xerox printing, compact file size)
A4_SHORT_PX = 1240
A4_LONG_PX = 1754
PAGE_MARGIN_PX = 32
PDF_RESOLUTION_DPI = 150.0


def _to_rgb_white_bg(img: Image.Image) -> Image.Image:
    if img.mode in ("RGBA", "LA", "PA"):
        bg = Image.new("RGB", img.size, (255, 255, 255))
        alpha = img.split()[-1]
        bg.paste(img.convert("RGB"), mask=alpha)
        return bg
    if img.mode == "P":
        if "transparency" in img.info:
            rgba = img.convert("RGBA")
            bg = Image.new("RGB", rgba.size, (255, 255, 255))
            bg.paste(rgba.convert("RGB"), mask=rgba.split()[-1])
            return bg
        return img.convert("RGB")
    if img.mode != "RGB":
        return img.convert("RGB")
    return img


def _fit_on_a4_page(img: Image.Image) -> Image.Image:
    w, h = img.size
    if w <= 0 or h <= 0:
        raise ValueError("Image has invalid dimensions.")

    if w > h:
        page_w, page_h = A4_LONG_PX, A4_SHORT_PX
    else:
        page_w, page_h = A4_SHORT_PX, A4_LONG_PX

    max_w = page_w - 2 * PAGE_MARGIN_PX
    max_h = page_h - 2 * PAGE_MARGIN_PX
    scale = min(max_w / w, max_h / h)
    new_w = max(1, round(w * scale))
    new_h = max(1, round(h * scale))

    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    page = Image.new("RGB", (page_w, page_h), (255, 255, 255))
    offset_x = (page_w - new_w) // 2
    offset_y = (page_h - new_h) // 2
    page.paste(resized, (offset_x, offset_y))
    return page


def _load_rgb_image(item) -> Image.Image:
    try:
        if hasattr(item, "seek"):
            item.seek(0)
        with Image.open(item) as raw:
            transposed = ImageOps.exif_transpose(raw)
            return _to_rgb_white_bg(transposed)
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError(f"Could not read one of the selected images: {exc}") from exc


def images_to_pdf_bytes(file_items) -> tuple[bytes, int]:
    """Convert an ordered sequence of image file objects/paths into one multi-page PDF."""
    pages = []
    try:
        for item in file_items:
            rgb = _load_rgb_image(item)
            try:
                page = _fit_on_a4_page(rgb)
                pages.append(page)
            finally:
                rgb.close()

        if not pages:
            raise ValueError("Please select at least one image to convert.")

        buffer = io.BytesIO()
        pages[0].save(
            buffer,
            format="PDF",
            save_all=True,
            append_images=pages[1:],
            resolution=PDF_RESOLUTION_DPI,
        )
        return buffer.getvalue(), len(pages)
    finally:
        for page in pages:
            page.close()


def _build_two_images_one_page_canvas(top_item, bottom_item) -> Image.Image:
    """Create a single A4 portrait RGB image with top_item above bottom_item."""
    top_img = _load_rgb_image(top_item)
    bottom_img = _load_rgb_image(bottom_item)
    try:
        page_w, page_h = A4_SHORT_PX, A4_LONG_PX
        half_h = page_h // 2
        pad_x = 56
        pad_y = 56
        slot_w = page_w - 2 * pad_x
        slot_h = half_h - 2 * pad_y

        page = Image.new("RGB", (page_w, page_h), (255, 255, 255))

        for idx, img in enumerate((top_img, bottom_img)):
            w, h = img.size
            if w <= 0 or h <= 0:
                raise ValueError("One of the selected images has invalid dimensions.")
            scale = min(slot_w / w, slot_h / h)
            new_w = max(1, round(w * scale))
            new_h = max(1, round(h * scale))
            resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
            try:
                y_start = 0 if idx == 0 else half_h
                offset_x = (page_w - new_w) // 2
                offset_y = y_start + (half_h - new_h) // 2
                page.paste(resized, (offset_x, offset_y))
            finally:
                resized.close()

        return page
    finally:
        top_img.close()
        bottom_img.close()


def merge_two_images_one_page_pdf_bytes(top_item, bottom_item) -> bytes:
    """Stack two images vertically (front on top, back on bottom) into a single 1-page A4 PDF."""
    page = _build_two_images_one_page_canvas(top_item, bottom_item)
    try:
        buf = io.BytesIO()
        page.save(buf, format="PDF", resolution=PDF_RESOLUTION_DPI)
        return buf.getvalue()
    finally:
        page.close()


def merge_two_images_one_page_jpg_bytes(top_item, bottom_item) -> bytes:
    """Stack two images vertically (front on top, back on bottom) into a single 1-page A4 JPEG."""
    page = _build_two_images_one_page_canvas(top_item, bottom_item)
    try:
        buf = io.BytesIO()
        page.save(buf, format="JPEG", quality=92, dpi=(150, 150))
        return buf.getvalue()
    finally:
        page.close()


_PDF_PAGE_RE = re.compile(rb"/Type\s*/Page(?!s)\b")


def count_pdf_pages_from_file(file_obj) -> tuple[int, bool]:
    """Return (page_count, is_estimated) for a PDF file object."""
    try:
        pos = file_obj.tell() if hasattr(file_obj, "tell") else None
        if hasattr(file_obj, "seek"):
            file_obj.seek(0)
        data = file_obj.read()
        if pos is not None and hasattr(file_obj, "seek"):
            file_obj.seek(pos)
        matches = len(_PDF_PAGE_RE.findall(data))
        if matches > 0:
            return matches, False
    except Exception:
        pass
    return 1, True
