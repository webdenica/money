from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class CoinSeed:
    symbol: str
    name: str
    coingecko_id: str | None
    binance_symbol: str | None
    dexscreener_address: str | None
    price_source: str
    default_price_usd: Decimal
    color: str


GRAM_JETTON_ADDRESS = "EQC47093oX5Xhb0xuk2lCr2RhS8rj-vul61u4W2UH5ORmG_O"

SYSTEM_COINS: list[CoinSeed] = [
    CoinSeed("USDT", "Tether USD", "tether", None, None, "fixed_usd", Decimal("1.00"), "#26A17B"),
    CoinSeed("ETH", "Ethereum", "ethereum", "ETHUSDT", None, "coingecko", Decimal("3200.00"), "#627EEA"),
    CoinSeed("SOL", "Solana", "solana", "SOLUSDT", None, "coingecko", Decimal("185.00"), "#14F195"),
    CoinSeed(
        "GRAM",
        "Gram (TON)",
        "the-open-network",
        "TONUSDT",
        GRAM_JETTON_ADDRESS,
        "coingecko",
        Decimal("3.50"),
        "#0098EA",
    ),
    CoinSeed("XRP", "XRP", "ripple", "XRPUSDT", None, "coingecko", Decimal("2.20"), "#3B82F6"),
    CoinSeed("EVAA", "EVAA Protocol", "evaa-protocol", None, None, "coingecko", Decimal("0.85"), "#38BDF8"),
    CoinSeed("STRK", "Starknet", "starknet", "STRKUSDT", None, "coingecko", Decimal("0.45"), "#EC4899"),
    CoinSeed("BERA", "Berachain", "berachain-bera", "BERAUSDT", None, "coingecko", Decimal("5.50"), "#D97706"),
    CoinSeed("FARTCOIN", "Fartcoin", "fartcoin", None, None, "coingecko", Decimal("0.70"), "#84CC16"),
    CoinSeed("ARB", "Arbitrum", "arbitrum", "ARBUSDT", None, "coingecko", Decimal("0.80"), "#28A0F0"),
    CoinSeed(
        "TRUMP", "Official Trump", "official-trump", "TRUMPUSDT", None, "coingecko", Decimal("18.00"), "#EF4444"
    ),
    CoinSeed("MANTRA", "MANTRA", "mantra", "OMUSDT", None, "coingecko", Decimal("3.80"), "#F472B6"),
    CoinSeed("BONK", "Bonk", "bonk", "BONKUSDT", None, "coingecko", Decimal("0.000028"), "#F59E0B"),
    CoinSeed("DOGE", "Dogecoin", "dogecoin", "DOGEUSDT", None, "coingecko", Decimal("0.32"), "#C2A633"),
    CoinSeed("TRX", "TRON", "tron", "TRXUSDT", None, "coingecko", Decimal("0.24"), "#FF060A"),
    CoinSeed("ASTER", "Aster", "aster-2", "ASTERUSDT", None, "coingecko", Decimal("1.10"), "#A855F7"),
]
