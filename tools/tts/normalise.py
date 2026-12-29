"""Turn script text into text the voice reads correctly.

To fix a word, add a line to one of the tables below. A value of the form
"/.../" is a phoneme string (misaki IPA); anything else is a plain respelling.
"""
import re

from num2words import num2words

# Whole words, matched case-insensitively.
PRONUNCIATIONS = {
    "haaientanden": "/hˈIəntˌandən/",
    "erf": "/ˈɛəɹf/",
    "promille": "/pɹəmˈɪl/",
    "uitrit": "/ˈWtɹɪt/",
    "fietsstraat": "/fˈitstɹˌɑːt/",
    "bromfiets": "/bɹˈɒmfits/",
    "snorfiets": "/snˈɔːfits/",
    "voorrang": "/fˈɔːɹaŋ/",
    "stilstaan": "/stˈɪlstɑːn/",
    "parkeren": "/pɑːkˈɪəɹən/",
    "uitgezonderd": "/ˈWtɡəzˌɒndəɹt/",
    "bestemmingsverkeer": "/bəstˈɛmɪŋsfəkˌɛə/",
    "vergunninghouders": "/fəxˈʌnɪŋhˌWdəz/",
    "alleen": "/alˈAn/",
    "sjoerd": "/ʃˈʊəɹt/",
    "truus": "/tɹˈuːs/",
    "appeltaart": "/ˈapəltˌɑːt/",
    "utrecht": "/jˈuːtɹɛkt/",
    "eindhoven": "/ˈIndhˌQvən/",
    "leiden": "/lˈIdən/",
    "delft": "/dˈɛlft/",
    "rotterdam": "/ɹˌɒtədˈam/",
    "afsluitdijk": "/ˈafslWtdˌIk/",
    "rijbewijs": "/ɹˈIbəvˌIs/",
}
# Multi-word names, replaced before single words.
PHRASES = {
    "Annie de Wit": "Annie de [Wit](/vˈɪt/)",
    "Den Haag": "[Den](/dˈɛn/) [Haag](/hˈɑːx/)",
}
# Case-sensitive. Listed initialisms are spelled out letter by letter.
SPELL_OUT = ["CBR", "APK", "ABS", "ESC", "RVV", "WA", "RDW", "BOB", "EU", "GPS"]
SPECIAL = {"ADAS": "/ˈAdas/", "DAF": "/dˈaf/"}
# Numbers that are read in a fixed way.
FIXED_NUMBERS = {"112": "one one two"}
UNITS = {
    "km/h": "kilometres per hour",
    "km": "kilometres",
    "kg": "kilos",
    "cm": "centimetres",
    "mm": "millimetres",
    "m": "metres",
    "%": "per cent",
}
# A letter "A" must not be read as the article.
LETTER_A = "[A](/ˈA/)"


def number(n: str) -> str:
    if "." in n:
        whole, frac = n.split(".", 1)
        return f"{number(whole)} point " + " ".join(number(d) for d in frac)
    if len(n) > 1 and n[0] == "0":
        return " ".join(number(d) for d in n)
    return num2words(int(n), lang="en_GB").replace(",", "")


def year(n: str) -> str:
    high, low = int(n[:2]), int(n[2:])
    if int(n) % 1000 < 10:  # 2000 to 2009
        return number(n)
    if low == 0:
        return f"{number(str(high))} hundred"
    return f"{number(str(high))} {'oh ' if low < 10 else ''}{number(str(low))}"


def _time(m):
    h, mins = int(m[1]), int(m[2])
    if mins == 0:
        return f"{number(str(h))} o'clock" if h <= 12 else f"{number(str(h))} hundred"
    tail = f"oh {number(str(mins))}" if mins < 10 else number(str(mins))
    return f"{number(str(h))} {tail}"


def _spell(word):
    return " ".join(LETTER_A if c == "A" else c for c in word)


def _markup(word, value):
    return f"[{word}]({value})" if value.startswith("/") else value


def normalise(text: str) -> str:
    t = text.replace("’", "'").replace("‘", "'")
    t = re.sub(r"[\[\]*_#\"“”]", "", t)
    t = re.sub(r"\s*[—–]\s+", ", ", t)
    for phrase, repl in PHRASES.items():
        t = re.sub(rf"\b{re.escape(phrase)}\b", lambda m: repl, t)
    # motorway, road and licence-category codes: A2, N201, AM
    t = re.sub(r"\b([AN])(\d{1,3})\b",
               lambda m: f"{_spell(m[1])} {number(m[2])}", t)
    for w in SPELL_OUT:
        t = re.sub(rf"\b{w}(?=s?\b)", lambda m, w=w: _spell(w), t)
    for w, v in SPECIAL.items():
        t = re.sub(rf"\b{w}\b", lambda m, w=w, v=v: _markup(w, v), t)
    t = re.sub(r"\b([01]?\d|2[0-4]):([0-5]\d)\b", _time, t)
    t = re.sub(r"(?<=\d),(?=\d{3}\b)", "", t)  # 3,500
    t = re.sub(r"(\d)\s*[-–—]\s*(?=\d)", r"\1 to ", t)  # ranges
    for unit, word in UNITS.items():
        end = "" if unit == "%" else r"(?![\w/])"
        t = re.sub(rf"(\d)\s?{re.escape(unit)}{end}",
                   lambda m, word=word: f"{m[1]} {word}", t)
    t = re.sub(r"\b(\d+)(?:st|nd|rd|th)\b",
               lambda m: num2words(int(m[1]), to="ordinal", lang="en_GB"), t)
    # years, when introduced by a word that makes them one
    t = re.sub(r"\b(in|since|of|January|July|from) (19\d\d|20\d\d)\b",
               lambda m: f"{m[1]} {year(m[2])}", t)
    t = re.sub(r"(?<![\d.])\d+(?:\.\d+)?",
               lambda m: FIXED_NUMBERS.get(m[0]) or number(m[0]), t)
    for word, value in PRONUNCIATIONS.items():
        # skip words already inside [..](/../) markup
        t = re.sub(rf"(?<![\[/\w])({word})(?![\]\w])",
                   lambda m, value=value: _markup(m[1], value), t, flags=re.I)
    return re.sub(r"\s+", " ", t).strip()
