"""자료 카드의 예시 그림을 그린다: python research/tws-cards/draw.py  → research/tws-cards/img/tws-NN.png
카드 글(cards.json)에 있는 것만 단순한 그림으로 옮긴다. 실제 사진·영상 화면·앨범 표지를 본뜨지 않고, 사람은 얼굴 없이 그린다."""
import math, pathlib
from playwright.sync_api import sync_playwright
W, H = 1200, 675
LAV, DEEP, YEL, MINT, INK, MUTE, BG, SKIN = "#c8b1f6", "#8f6fe0", "#f6d873", "#7fe0a6", "#f3f3f6", "#a3a3ad", "#1b1a24", "#f2cfb4"
HAIR = ["#3a2c2a", "#5b4334", "#2b2a33", "#7a5a3c", "#403648", "#8a6b52"]
def rect(x, y, w, h, f, r=0, x2=""): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" {x2}/>'
def circ(x, y, r, f, x2=""): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" {x2}/>'
def line(pts, c, w=6, x2=""): return f'<polyline points="{" ".join(f"{a},{b}" for a, b in pts)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {x2}/>'
def text(x, y, s, size=28, f=INK, a="middle", w=600): return f'<text x="{x}" y="{y}" font-size="{size}" fill="{f}" text-anchor="{a}" font-weight="{w}">{s}</text>'
def star(x, y, r, f): return f'<polygon points="{" ".join(f"{x + (r if i % 2 == 0 else r * .45) * math.sin(i * math.pi / 5):.1f},{y - (r if i % 2 == 0 else r * .45) * math.cos(i * math.pi / 5):.1f}" for i in range(10))}" fill="{f}"/>'
UP, DOWN, WAVE, OUT, PUSH, HEAD = [(16, -26), (24, -58)], [(12, 30), (12, 58)], [(24, 4), (32, -34)], [(30, 4), (58, 0)], [(26, 10), (56, 2)], [(28, -14), (10, -46)]
def man(x, y, s=1, top=LAV, pants="#3b3950", L=DOWN, R=DOWN, legs=((-12, 78), (12, 78)), hair=0, lean=0):
    """(x, y) = 발 가운데. L·R = 어깨에서 팔꿈치·손까지(바깥쪽이 +)"""
    arm = lambda side, p: line([(side * 26, -128)] + [(side * (26 + a), -128 + b) for a, b in p], top, 15) + circ(side * (26 + p[-1][0]), -128 + p[-1][1], 9, SKIN)
    return (f'<g transform="translate({x},{y}) rotate({lean}) scale({s})">' + "".join(line([(8 * (1 if a > 0 else -1), -78), (a, b - 78)], pants, 19) for a, b in legs)
            + rect(-29, -142, 58, 76, top, 22) + arm(-1, L) + arm(1, R) + circ(0, -172, 27, SKIN) + f'<path d="M-29,-170 A29,29 0 0 1 29,-170 Q16,-186 0,-182 Q-14,-180 -29,-170Z" fill="{HAIR[hair % 6]}"/></g>')
def row(xs, y, s, tops, **k): return "".join(man(x, y, s, tops[i % len(tops)], hair=i, **k) for i, x in enumerate(xs))
def clip(i, x, y, w, h, body): return f'<clipPath id="c{i}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="20"/></clipPath><g clip-path="url(#c{i})"><g transform="translate({x},{y})">{body}</g></g>'
SIX = [LAV, "#e8e4f4", DEEP, YEL, "#b9d9f2", MINT]
JUMP = ((-34, 52), (30, 60))

def concept():
    w, h = 376, 290
    white, navy = "#f1eefa", "#4a5a8a"
    door = rect(0, 0, w, h, "#e9dcc4") + rect(0, 230, w, 60, "#b98f63") + rect(150, 50, 110, 180, "#8a6242", 6) + rect(162, 62, 86, 60, "#cfe5f3", 4) + rect(260, 50, 12, 180, "#6e4c33") + rect(24, 60, 100, 74, "#fff7c9", 6) + text(74, 92, "먼저", 21, "#4b4130") + text(74, 120, "인사하기", 21, "#4b4130") + man(205, 262, .82, white, navy, R=WAVE, L=HEAD, hair=1) + man(326, 262, .7, white, navy, hair=2)
    jump = rect(0, 0, w, h, "#9fd3ef") + circ(322, 48, 26, "#fff2b0") + rect(0, 220, w, 70, "#7dbb74") + line([(214, 226), (214, 112)], "#fff", 6) + line([(330, 226), (330, 112)], "#fff", 6) + line([(214, 124), (330, 124)], YEL, 6) + rect(226, 200, 130, 34, "#5876b8", 10) + f'<g transform="translate(272,108) rotate(78) translate(0,70)">{man(0, 0, .6, white, navy, L=UP, R=UP, hair=3)}</g>' + "".join(man(x, 268, .62, white, navy, L=PUSH, R=PUSH, hair=i) for i, x in enumerate((38, 104))) + "".join(line([(140 + d, 182 - d * .5), (160 + d, 172 - d * .5)], "#fff", 5) for d in (0, 22, 44))
    hall = rect(0, 0, w, h, "#2a2238") + rect(0, 214, w, 76, "#5d4028") + "".join(rect(x, 0, 34, 200, "#7a2f45") for x in (0, 38, 304, 342)) + '<polygon points="190,0 120,250 268,250" fill="#f6d873" opacity=".22"/>' + '<ellipse cx="194" cy="250" rx="78" ry="16" fill="#f6d873" opacity=".35"/>' + man(194, 254, .8, white, "#26263a", L=UP, R=OUT, hair=0, legs=((-26, 70), (20, 78))) + man(328, 280, .66, "#5b5570", "#26263a", hair=4) + '<path d="M322,160 q-6,10 0,14 q6,-4 0,-14" fill="#9fd3ef"/>'
    bells = "".join(line([(x, y), (x, y + 16)], "#d8e8e0", 2) + f'<path d="M{x - 11},{y + 32} a11,13 0 0 1 22,0Z" fill="{c}"/>' + line([(x, y + 32), (x, y + 46)], "#d8e8e0", 2) + rect(x - 4, y + 46, 8, 16, "#fff", 1) for x, y, c in ((84, 78, "#a8dcf0"), (124, 104, YEL), (164, 84, "#f3b8c6"), (206, 104, "#a8dcf0"), (248, 82, MINT), (290, 102, "#f3b8c6")))
    tree = rect(0, 0, w, h, "#cfe9f5") + rect(0, 226, w, 64, "#93c98a") + rect(176, 90, 24, 150, "#7b5a3e") + "".join(circ(x, y, r, "#5fa56a") for x, y, r in ((110, 62, 54), (188, 44, 66), (268, 62, 54))) + bells + man(120, 272, .74, "#ffffff", "#f4f4f8", hair=1) + man(262, 272, .74, "#ffffff", "#f4f4f8", R=WAVE, hair=5)
    wins = "".join(rect(x, y, 22, 28, "#f6d873" if (x + y) % 3 else "#3a4266", 2) for x in (150, 186, 222) for y in range(20, 230, 44))
    wall = rect(0, 0, w, h, "#39406a") + rect(0, 150, w, 140, "#5a5486") + rect(136, 0, 122, 236, "#23273f") + wins + rect(0, 236, w, 54, "#2b2d3d") + "".join(rect(x, 244, 30, 40, "#e9e9f2") for x in range(14, 376, 60)) + man(258, 168, .62, YEL, "#26263a", L=UP, R=[(4, -30), (-10, -58)], legs=((-22, 58), (18, 72)), hair=2) + "".join(man(x, 280, .56, c, "#26263a", L=UP, R=UP, hair=i) for i, (x, c) in enumerate(((40, LAV), (92, white), (330, MINT))))
    P = [("plot twist", door), ("If I’m S, Can You Be My N?", jump), ("Last Festival", hall), ("はじめまして", tree), ("Call My Name", wall)]
    out = ""
    for i, (t, b) in enumerate(P):
        x, y = (18 + i * 394, 20) if i < 3 else (215 + (i - 3) * 394, 340)
        out += clip(i, x, y, w, h, b + rect(0, h - 38, w, 38, "#101018", 0, 'opacity=".82"') + text(14, h - 12, t, 21, INK, "start"))
    return out

def releases():
    X = lambda ym: 90 + ((int(ym[:4]) - 2024) * 12 + int(ym[5:]) - 1) * 30
    o = text(70, 92, "발매작", 40, INK, "start", 700) + line([(80, 350), (1130, 350)], "#55516a", 4) + "".join(text(X(f"{y}.01"), 392, y, 24, MUTE, "start") + line([(X(f"{y}.01"), 338), (X(f"{y}.01"), 362)], "#55516a", 3) for y in (2024, 2025, 2026))
    for i, (d, t) in enumerate((("2024.01", "Sparkling Blue"), ("2024.06", "SUMMER BEAT!"), ("2024.11", "Last Bell"), ("2025.04", "TRY WITH US"), ("2025.10", "play hard"), ("2026.02", "Nice to see you again"), ("2026.04", "NO TRAGEDY"), ("2026.06", "Dream With Us"), ("2026.11", "TO US"))):
        y = (296, 236, 176)[i % 3]; o += line([(X(d), 350), (X(d), y + 10)], LAV, 2) + circ(X(d), 350, 10, LAV) + text(X(d), y, t, 21, INK, "end" if i == 8 else "middle")
    for d, t in (("2025.07", "はじめまして"), ("2026.08", "SODA SODA")): o += line([(X(d), 350), (X(d), 440)], YEL, 2) + circ(X(d), 350, 10, YEL) + text(X(d), 472, t, 23)
    return o + circ(80, 556, 10, LAV) + text(102, 565, "한국", 24, MUTE, "start") + circ(190, 556, 10, YEL) + text(212, 565, "일본", 24, MUTE, "start")

def sales():
    o = text(70, 92, "일본 첫 주 판매", 40, INK, "start", 700) + text(70, 134, "카드에 적힌 숫자 그대로예요. 단위: 장", 24, MUTE, "start", 400)
    for i, (t, d, v, s) in enumerate((("はじめまして", "2025년 7월", 186554, "186,554"), ("NO TRAGEDY", "2026년 4월", 220000, "약 22만"), ("SODA SODA", "2026년 8월", 225853, "225,853"))):
        y = 206 + i * 122; w = v / 225853 * 560
        o += text(70, y + 30, t, 28, INK, "start") + text(70, y + 62, d, 22, MUTE, "start", 400) + f'<path d="M330,{y} h{w - 8} a8,8 0 0 1 8,8 v46 a8,8 0 0 1 -8,8 h-{w - 8}Z" fill="#a07fec"/>' + text(330 + w + 18, y + 41, s, 28, INK, "start")
    return o + line([(330, 190), (330, 536)], "#55516a", 2)

def tv():
    fest = "".join(rect(x, 214, 10, 180, "#55516a") for x in (700, 1080)) + rect(690, 196, 410, 22, "#55516a", 6) + "".join(f'<polygon points="{x},218 {x - 44},400 {x + 44},400" fill="{c}" opacity=".3"/>' for x, c in ((770, LAV), (895, YEL), (1020, MINT))) + rect(680, 400, 430, 26, "#3b3950", 6) + row([740, 802, 864, 926, 988, 1050], 400, .56, SIX, R=UP) + "".join(circ(x, 500 + (i % 2) * 14, 26, "#0f0e16") for i, x in enumerate(range(690, 1120, 46)))
    return rect(90, 150, 500, 320, "#3b3950", 26) + rect(114, 174, 452, 272, "#2b3a66", 12) + '<ellipse cx="340" cy="424" rx="200" ry="16" fill="#c8b1f6" opacity=".35"/>' + row([172, 239, 306, 373, 440, 507], 424, .66, SIX, L=OUT, R=UP) + rect(230, 470, 220, 14, "#55516a", 7) + text(340, 548, "음악 방송", 30) + fest + text(895, 580, "페스티벌·행사", 30)

def tickets():
    stage = rect(0, 0, W, 430, "#251f3d") + "".join(f'<polygon points="{x},0 {x - 90},380 {x + 90},380" fill="{c}" opacity=".16"/>' for x, c in ((220, LAV), (600, YEL), (980, LAV))) + rect(180, 372, 840, 40, "#55467e", 10) + row([330, 438, 546, 654, 762, 870], 374, .92, SIX, L=OUT, R=UP)
    crowd = "".join(line([(x, 452 + (i % 3) * 12), (x + 9, 408 + (i % 3) * 12)], (LAV, YEL, MINT)[i % 3], 7) + circ(x - 12, 490 + (i % 3) * 12, 26, "#0f0e16") for i, x in enumerate(range(40, 1200, 58)))
    t = lambda x, n, p: rect(x, 548, 340, 84, INK, 12) + circ(x + 250, 548, 10, BG) + circ(x + 250, 632, 10, BG) + line([(x + 250, 566), (x + 250, 616)], "#b8b4c8", 3, 'stroke-dasharray="4 9"') + text(x + 22, 582, n, 20, "#4b4860", "start") + text(x + 22, 615, p, 27, "#1b1a24", "start", 700)
    return stage + rect(0, 430, W, 245, BG) + crowd + t(150, "2026 투어 指定席", "15,000円") + t(530, "2026 투어 VIP席", "26,000円")

def disc(x, y, t, d, c): return rect(x, y, 330, 330, c, 14) + circ(x + 165, y + 150, 100, "#ffffff", 'opacity=".35"') + circ(x + 165, y + 150, 24, BG) + text(x + 165, y + 298, t, 32, "#1b1a24", w=700) + text(x + 165, y + 382, d, 28, MUTE)
def magnet():
    m = f'<path d="M150,210 h54 v90 a51,51 0 0 0 102,0 v-90 h54 v90 a105,105 0 0 1 -210,0Z" fill="{LAV}"/>' + rect(150, 190, 54, 44, "#f3a0a0") + rect(306, 190, 54, 44, "#9cc4f0") + text(177, 222, "S", 28, "#1b1a24") + text(333, 222, "N", 28, "#1b1a24")
    run = man(488, 420, 1.15, YEL, L=[(22, 14), (40, -8)], R=[(20, 18), (44, 2)], legs=((-44, 58), (38, 70)), lean=8, hair=1) + "".join(line([(400 - d, 250 + d * 2), (430 - d, 250 + d * 2)], MUTE, 5) for d in (0, 16, 32))
    st = '<polygon points="730,140 650,420 812,420" fill="#f6d873" opacity=".2"/>' + '<ellipse cx="731" cy="420" rx="84" ry="15" fill="#f6d873" opacity=".35"/>' + man(731, 422, 1.05, "#e8e4f4", L=UP, R=OUT, hair=3)
    return text(70, 92, "노래가 다루는 내용", 40, INK, "start", 700) + m + run + st + star(985, 290, 96, LAV) + "".join(line(p, BG, 8) for p in ([(985, 200), (972, 262), (1000, 300), (980, 372)],)) + "".join(star(x, y, 14, YEL) for x, y in ((880, 200), (1090, 196), (1096, 392))) + "".join(text(x, 500, t, 25, MUTE) for x, t in ((255, "자석의 S극과 N극"), (488, "달려가자"), (731, "한 사람을 위한 무대"), (985, "별을 부수고")))

NAMES = [("SHINYU", "신유"), ("DOHOON", "도훈"), ("YOUNGJAE", "영재"), ("HANJIN", "한진"), ("JIHOON", "지훈"), ("KYUNGMIN", "경민")]
XS = [150, 330, 510, 690, 870, 1050]
CARDS = {
    "01": lambda: '<ellipse cx="600" cy="440" rx="500" ry="34" fill="#c8b1f6" opacity=".2"/>' + row([250, 390, 530, 670, 810, 950], 440, 1.45, SIX) + text(600, 96, "한국의 6인조 보이그룹", 40, w=700) + rect(230, 506, 340, 78, "#2b2838", 39) + text(400, 555, "한국 데뷔 2024.1.22", 28, LAV) + rect(630, 506, 340, 78, "#2b2838", 39) + text(800, 555, "일본 데뷔 2025.7.2", 28, YEL),
    "02": lambda: text(600, 120, "PLEDIS Entertainment", 42, w=700) + line([(600, 150), (600, 210)], "#55516a", 4) + line([(330, 250), (330, 210), (870, 210), (870, 250)], "#55516a", 4) + rect(160, 250, 340, 150, "#2b2838", 24) + text(330, 338, "SEVENTEEN", 38) + rect(700, 250, 340, 150, LAV, 24) + text(870, 338, "TWS", 44, "#1b1a24", w=700) + line([(516, 325), (668, 325)], YEL, 5) + line([(652, 311), (668, 325), (652, 339)], YEL, 5) + text(592, 300, "9년 만", 28, YEL) + text(600, 510, "일본에서는 「SEVENTEENの弟分」(동생 그룹)이라고 소개", 28, MUTE),
    "03": lambda: circ(290, 270, 130, "#2b2838") + circ(290, 270, 130, "none", f'stroke="{LAV}" stroke-width="10"') + line([(290, 270), (290, 180)], INK, 9) + line([(290, 270), (350, 306)], INK, 9) + text(290, 470, "24시간", 32) + text(480, 290, "+", 60, MUTE) + rect(560, 150, 240, 240, "#2b2838", 22) + rect(560, 150, 240, 56, LAV, 22) + "".join(rect(584 + (i % 4) * 50, 236 + (i // 4) * 62, 38, 38, YEL, 8) for i in range(7)) + text(680, 470, "7일", 32) + text(866, 290, "=", 60, MUTE) + text(1020, 270, "TWS", 74, w=800) + text(1020, 322, "언제나 함께", 28, MUTE) + text(600, 590, "팬 이름 42(SAI)", 32, YEL),
    "04": lambda: text(600, 92, "멤버 6명 (나이순)", 40, w=700) + "".join(rect(x - 82, 140, 164, 400, "#2b2838", 22) + man(x, 410, 1.12, SIX[i], hair=i) + text(x, 466, NAMES[i][0], 25) + text(x, 504, NAMES[i][1], 25, MUTE) for i, x in enumerate(XS)),
    "05": concept,
    "06": lambda: rect(0, 0, W, 470, "#e9dcc4") + rect(0, 470, W, 205, "#b98f63") + "".join(rect(x, 90, 190, 190, "#cfe5f3", 8) + line([(x + 95, 90), (x + 95, 280)], "#fff", 8) for x in (90, 330, 680, 920)) + man(390, 590, 1.75, "#f1eefa", "#4a5a8a", R=WAVE, L=HEAD, hair=1) + man(810, 590, 1.75, "#f1eefa", "#4a5a8a", hair=4) + rect(536, 330, 128, 74, "#fff", 37) + "".join(circ(x, 367, 8, "#8f8aa3") for x in (572, 600, 628)),
    "07": releases, "08": magnet,
    "09": lambda: text(600, 88, "일본 싱글", 40, w=700) + disc(230, 130, "はじめまして", "2025.7.2", "#cfe9f5") + disc(640, 130, "SODA SODA", "2026.8.4", MINT),
    "10": tickets, "11": tv, "12": sales,
}
if __name__ == "__main__":
    out = pathlib.Path(__file__).parent / "img"; out.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome"); g = b.new_page(viewport={"width": W, "height": H})
        for k, f in CARDS.items():
            tag = rect(W - 262, H - 46, 246, 32, "#101018", 16, 'opacity=".78"') + text(W - 139, H - 24, "예시 그림 · 공식 이미지 아님", 17, INK)
            g.set_content(f'<body style="margin:0"><svg width="{W}" height="{H}" font-family="Pretendard,\'Malgun Gothic\',\'Yu Gothic\',sans-serif">{rect(0, 0, W, H, BG)}{f()}{tag}</svg>')
            g.screenshot(path=out / f"tws-{k}.png")
        b.close()
