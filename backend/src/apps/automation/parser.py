import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

SYMBOL_TO_CURRENCY: dict[str, str] = {
    "$": "USD",
    "€": "EUR",
    "£": "GBP",
    "₽": "RUB",
    "₾": "GEL",
    "₺": "TRY",
    "₴": "UAH",
    "₸": "KZT",
    "֏": "AMD",
    "₼": "AZN",
    "¥": "JPY",
}

KNOWN_CURRENCIES = (
    "USD|USDT|USDC|GEL|EUR|GBP|TRY|RUB|AMD|AZN|KZT|UAH|AED|PLN|CHF|JPY|CAD|AUD|CZK|RSD|THB|VND|IDR"
)

_IGNORE_PATTERN = re.compile(
    r"(?:\bdeclined\b|\bfailed\b|\binsufficient\b|\botp\b|\b3ds\b|"
    r"отклонен|отказ|недостаточно средств|verification code|security code|"
    r"one-time|код подтверждения|пароль для подтверждения)",
    re.IGNORECASE,
)

_REFUND_KEYWORDS = (
    "refund",
    "refunded",
    "reversed",
    "возврат",
    "отмена покупки",
    "зачисление",
    "пополнение",
    "credited",
    "top up",
    "top-up",
    "deposit",
)

_GENERIC_TITLES = {
    "google wallet",
    "google кошелек",
    "google кошелёк",
    "google pay",
    "redotpay",
    "redot pay",
    "wallet",
    "кошелек",
    "кошелёк",
    "payment",
    "оплата",
    "purchase",
    "transaction",
}

_CARD_LAST4_PATTERNS = (
    re.compile(r"(?:•{2,4}|\*{2,4}|\.{2,4}|x{2,4})\s*(\d{4})\b", re.IGNORECASE),
    re.compile(r"(?:ending\s+in|card\s+ending|карт[аыеу]\s*№?)\s*[^\d]{0,40}(\d{4})\b", re.IGNORECASE),
    re.compile(r"\bcard\s+(\d{4})\b", re.IGNORECASE),
)

_AMOUNT_BEFORE_CODE = re.compile(
    rf"(?<![\d.,])(\d{{1,3}}(?:[\s\u00a0]\d{{3}})*|\d+)(?:([.,])(\d{{1,4}}))?\s*({KNOWN_CURRENCIES})\b",
    re.IGNORECASE,
)
_CODE_BEFORE_AMOUNT = re.compile(
    rf"\b({KNOWN_CURRENCIES})\s*(\d{{1,3}}(?:[\s\u00a0]\d{{3}})*|\d+)(?:([.,])(\d{{1,4}}))?(?!\d)",
    re.IGNORECASE,
)
_SYMBOL_BEFORE_AMOUNT = re.compile(
    r"([$€£₽₾₺₴₸֏₼¥])\s*(\d{1,3}(?:[\s\u00a0]\d{3})*|\d+)(?:([.,])(\d{1,4}))?(?!\d)"
)
_AMOUNT_BEFORE_SYMBOL = re.compile(
    r"(?<![\d.,])(\d{1,3}(?:[\s\u00a0]\d{3})*|\d+)(?:([.,])(\d{1,4}))?\s*([$€£₽₾₺₴₸֏₼¥])"
)

_CATEGORY_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("bolt", "uber", "yandex", "taxi", "metro", "bus", "airlines", "wizz", "ryanair"), "Транспорт"),
    (
        (
            "wolt",
            "glovo",
            "carrefour",
            "spar",
            "magniti",
            "nikora",
            "orinabiji",
            "agrohub",
            "goodwill",
            "fresco",
            "mcdonald",
            "kfc",
            "starbucks",
            "burger",
            "coffee",
            "cafe",
            "bakery",
            "pizza",
            "market",
        ),
        "Еда",
    ),
    (
        (
            "netflix",
            "spotify",
            "openai",
            "chatgpt",
            "cursor",
            "claude",
            "anthropic",
            "youtube",
            "apple.com",
            "google one",
            "telegram",
            "icloud",
            "steam",
            "playstation",
            "xbox",
            "vpn",
            "cloudflare",
            "digitalocean",
            "hetzner",
            "hostinger",
        ),
        "Подписки",
    ),
    (("pharmacy", "aversi", "psp", "gpc", "аптек", "clinic"), "Здоровье"),
)


@dataclass(frozen=True)
class ParsedNotification:
    amount: Decimal
    currency: str
    card_last4: str | None
    merchant: str
    category: str
    tx_type: str  # expense | income


def _to_decimal(int_part: str, frac_part: str | None) -> Decimal | None:
    clean_int = re.sub(r"[\s\u00a0]", "", int_part)
    num_str = f"{clean_int}.{frac_part}" if frac_part else clean_int
    try:
        val = Decimal(num_str)
    except InvalidOperation:
        return None
    return val if val > Decimal("0") else None


def extract_card_last4(text: str) -> str | None:
    for pattern in _CARD_LAST4_PATTERNS:
        match = pattern.search(text)
        if match:
            return match.group(1)
    return None


def extract_amount_and_currency(text: str) -> tuple[Decimal, str] | None:
    # Prefer explicit ISO currency codes first (e.g. "9,90 GEL", "USD 12.50")
    match = _AMOUNT_BEFORE_CODE.search(text)
    if match:
        val = _to_decimal(match.group(1), match.group(3))
        if val is not None:
            return val, match.group(4).upper()

    match = _CODE_BEFORE_AMOUNT.search(text)
    if match:
        val = _to_decimal(match.group(2), match.group(4))
        if val is not None:
            return val, match.group(1).upper()

    match = _SYMBOL_BEFORE_AMOUNT.search(text)
    if match:
        val = _to_decimal(match.group(2), match.group(4))
        currency = SYMBOL_TO_CURRENCY.get(match.group(1))
        if val is not None and currency:
            return val, currency

    match = _AMOUNT_BEFORE_SYMBOL.search(text)
    if match:
        val = _to_decimal(match.group(1), match.group(3))
        currency = SYMBOL_TO_CURRENCY.get(match.group(4))
        if val is not None and currency:
            return val, currency

    return None


def detect_category(merchant: str, tx_type: str) -> str:
    if tx_type == "income":
        return "Возврат / Пополнение"
    lowered = merchant.lower()
    for keywords, category in _CATEGORY_RULES:
        if any(k in lowered for k in keywords):
            return category
    return "Покупки по карте"


def parse_card_notification(
    title: str,
    body: str,
    source_package: str = "",
) -> tuple[ParsedNotification | None, str | None]:
    """
    Parse notification from Google Wallet / RedotPay / banking app.

    Returns (ParsedNotification, None) on success or (None, skip_reason) if ignored/unparseable.
    """
    title_clean = (title or "").strip()
    body_clean = (body or "").strip()
    combined = f"{title_clean} {body_clean}".strip()
    lowered = combined.lower()

    if not combined:
        return None, "Пустое уведомление"

    if _IGNORE_PATTERN.search(combined):
        return None, "Служебное или отклонённое уведомление"

    amount_pair = extract_amount_and_currency(body_clean) or extract_amount_and_currency(combined)
    if not amount_pair:
        return None, "Не найдена сумма с валютой"

    amount, currency = amount_pair
    card_last4 = extract_card_last4(body_clean) or extract_card_last4(combined)
    tx_type = "income" if any(word in lowered for word in _REFUND_KEYWORDS) else "expense"

    if title_clean and title_clean.lower() not in _GENERIC_TITLES:
        merchant = title_clean[:120]
    else:
        merchant = "RedotPay" if "redotpay" in (source_package.lower() + " " + lowered) else "Оплата картой"

    category = detect_category(merchant, tx_type)

    return (
        ParsedNotification(
            amount=amount,
            currency=currency,
            card_last4=card_last4,
            merchant=merchant,
            category=category,
            tx_type=tx_type,
        ),
        None,
    )
