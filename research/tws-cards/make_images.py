"""자료 카드에 붙일 실제 이미지를 만든다:  uv run --with pillow python research/tws-cards/make_images.py  → img/tws-NN.jpg
공식 사이트의 사진·표지·포스터와 공식 유튜브(HYBE LABELS) 뮤직비디오 화면을 내려받아 카드마다 한 장으로 모은다. 사진 자체는 손대지 않고 자르기만 한다.
사진의 권리는 PLEDIS Entertainment / HYBE 에 있다. 그래서 img/ 는 저장소에 올리지 않고 주소만 여기 적어 둔다."""
import io, pathlib, urllib.request
from PIL import Image, ImageDraw, ImageFont
HERE = pathlib.Path(__file__).parent; OUT = HERE / "img"; SRC = OUT / "src"; SRC.mkdir(parents=True, exist_ok=True)
JP = "https://image.weversejapan.com/official/live/tws/contents/"
MV = {"plot": "hVAc1Vf2ITU", "sn": "NRgZuuwD2WY", "last": "-XHCYeCGlgw", "try": "Csaj3X6PKxY", "over": "TzbGBkEh9ms", "hajime": "l_XsIzsGK4M", "you": "MiO16KlMPaU", "call": "3MPUCncZBR0", "svt": "-GQg25oP0S4"}
JACKET = {"sparkling": "7ec937598f3443abb5f5443efcb28091.png", "summer": "bf2492723b8e4a76a8a43a7f151eeb66.jpg", "last_bell": "5f37a25957c24fd9b9fcbfce6d419af7.jpg", "try": "8fb52d8ced8b49a29aefc2836e975d9b.png", "hajime": "f0267550d3d84391be5e287ef059bab4.jpg",
          "play_hard": "db57bffd5f7c46c098df2a5eff2a1166.jpg", "nice": "e3131d31b427471d9b3a90ff80f27b53.jpg", "no_tragedy": "7e561b7c85ff4dfa90a2c6e0dde20e6c.png", "dream": "20a81852ab424ca7ba11575961fc49d8.jpg", "soda": "14e697cb7ffd4d58a29875aa3b090927.jpg", "to_us": "0eb6154724e3437889d983cd556f7196.png"}
MEMBER = {"SHINYU": "88b6dbdf20464fd5893590a8fba7aafe", "DOHOON": "68b8f5821dfc4918846cd962ed10d52c", "YOUNGJAE": "e5132c5134c34104a99e64554d1807aa", "HANJIN": "d7f6e9117b2f4174afb2b11fe7aeccff", "JIHOON": "8e0e57527c3045d080a95fc359c5d61e", "KYUNGMIN": "865ce872af924b93b4363b953c8cd5b5"}
GROUP = JP + "profile/9/ae61fc1375454dcaa023ad0a4c28e7ce.jpg"
FANMEETING, TOUR = JP + "news/529/4aa4fc0e51ad49ff8f3fbaef6c0c4104.jpg", JP + "news/614/a582dacc748c4b57ab2c1c34435d76d3.jpg"
POPUP, GOODS = JP + "news/789/6cfdeb6bfd884e88b9ac78778d2cda15.jpg", JP + "news/789/1f253d5215a240f097b82f574aa8b342.jpg"
mv = lambda k, n: f"https://i.ytimg.com/vi/{MV[k]}/maxres{n}.jpg"      # 1·2·3 = 유튜브가 뽑은 영상 속 화면, default = 대표 화면
jk = lambda k: JP + "Discography/" + JACKET[k]
FONT = lambda size: ImageFont.truetype("C:/Windows/Fonts/malgunbd.ttf", size)  # 한글과 가나를 모두 가진 글꼴

def load(url):
    f = SRC / url.split("/", 3)[3].replace("/", "_").split("?")[0]
    if not f.exists():
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read())
    return Image.open(io.BytesIO(f.read_bytes())).convert("RGB")

def sheet(name, h, *rows, gap=12, strip=38):
    """rows: 줄마다 (주소, 이름표, 자를 곳 (왼, 위, 오른, 아래) 0~1) 목록. 높이 h 로 맞춰 가운데에 늘어놓는다. 이름표가 하나도 없으면 띠를 두지 않는다."""
    lines = []
    for row in rows:
        tiles = []
        for url, label, *crop in row:
            im = load(url); w0, h0 = im.size
            if crop: a, b, c, d = crop[0]; im = im.crop((int(a * w0), int(b * h0), int(c * w0), int(d * h0)))
            tiles.append((im.resize((round(im.width * h / im.height), h), Image.LANCZOS), label))
        lines.append(tiles)
    s = strip if any(l for r in lines for _, l in r) else 0
    W = max(sum(i.width for i, _ in r) + gap * (len(r) - 1) for r in lines)
    page = Image.new("RGB", (W, (h + s) * len(lines) + gap * (len(lines) - 1)), "#151517"); d = ImageDraw.Draw(page)
    for n, r in enumerate(lines):
        x, y = (W - sum(i.width for i, _ in r) - gap * (len(r) - 1)) // 2, n * (h + s + gap)
        for im, label in r:
            page.paste(im, (x, y))
            if label:
                size = 21
                while d.textlength(label, FONT(size)) > im.width - 6 and size > 13: size -= 1
                d.text((x + im.width / 2, y + h + s / 2), label, "#f3f3f6", FONT(size), anchor="mm")
            x += im.width + gap
    page.save(OUT / f"{name}.jpg", quality=88); print(name, page.size, (OUT / f"{name}.jpg").stat().st_size // 1024, "KB")

WIDE = (.17, 0, .82, .65)  # 대표 화면 왼쪽 아래의 회사 표시를 빼고 자른다
if __name__ == "__main__":
    sheet("tws-01", 800, [(GROUP, "")])
    sheet("tws-02", 520, [(mv("svt", "default"), "SEVENTEEN", WIDE), (GROUP, "TWS")])
    sheet("tws-03", 760, [(jk("sparkling"), "1st Mini Album「Sparkling Blue」"), (FANMEETING, "2ND FANMEETING <42:CLUB>")])
    names = list(MEMBER)
    sheet("tws-04", 470, *[[(JP + f"profile/9/{MEMBER[m]}.jpg", m, (0, 0, 1, .84)) for m in names[i:i + 3]] for i in (0, 3)])
    sheet("tws-05", 300, [(mv("plot", 3), "plot twist"), (mv("plot", "default"), "plot twist", WIDE), (mv("sn", "default"), "If I’m S, Can You Be My N?", WIDE)], [(mv("last", "default"), "Last Festival", WIDE), (mv("hajime", "default"), "はじめまして", (.3, .3, 1, 1)), (mv("call", 3), "Call My Name")])
    sheet("tws-06", 340, [(mv("plot", "default"), "", WIDE), (mv("plot", 1), "")], [(mv("plot", 2), ""), (mv("plot", 3), "")])
    J = [("sparkling", "2024.01 Sparkling Blue"), ("summer", "2024.06 SUMMER BEAT!"), ("last_bell", "2024.11 Last Bell"), ("try", "2025.04 TRY WITH US"), ("hajime", "2025.07 はじめまして"), ("play_hard", "2025.10 play hard"), ("nice", "2026.02 Nice to see you again"), ("no_tragedy", "2026.04 NO TRAGEDY"), ("dream", "2026.06 Dream With Us"), ("soda", "2026.08 SODA SODA"), ("to_us", "2026.11 TO US")]
    sheet("tws-07", 290, *[[(jk(k), t) for k, t in J[a:b]] for a, b in ((0, 4), (4, 8), (8, 11))])
    sheet("tws-08", 260, [(mv("sn", 1), "If I’m S, Can You Be My N?"), (mv("last", "default"), "Last Festival", WIDE), (mv("try", 1), "마음 따라 뛰는 건 멋지지 않아?"), (mv("over", 2), "OVERDRIVE")], [(mv("hajime", "default"), "はじめまして", (.3, .3, 1, 1)), (mv("you", 3), "You, You"), (mv("call", 3), "Call My Name")])
    sheet("tws-09", 640, [(jk("hajime"), "Japan 1st Single「はじめまして」"), (jk("soda"), "Japan 2nd Single「SODA SODA」")])
    sheet("tws-10", 700, [(FANMEETING, "2ND FANMEETING <42:CLUB>"), (TOUR, "2026 TOUR ‘24/7:FOR:YOU’")])
    sheet("tws-11", 900, [(POPUP, ""), (GOODS, "", (0, 0, 1, .6))])
    sheet("tws-12", 520, [(jk("sparkling"), "Sparkling Blue"), (jk("hajime"), "はじめまして")], [(jk("no_tragedy"), "NO TRAGEDY"), (jk("soda"), "SODA SODA")])
