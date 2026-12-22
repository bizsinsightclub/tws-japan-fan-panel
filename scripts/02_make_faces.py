"""참가자 얼굴 사진을 만든다: python scripts/02_make_faces.py  → artifact/face/<묶음><번호>.webp

실제 사람이 아니라 AI가 글 지시만으로 만든 가상 얼굴이다.
출처: SFHQ-T2I (David Beniaguev, MIT) https://www.kaggle.com/datasets/selfishgene/sfhq-t2i-synthetic-faces-from-text-2-image-models
고른 방법: 목록(SFHQ_T2I_dataset.csv)의 text_prompt 에서 "NN year old Japanese|East Asian|Korean", 19~35세만 남기고 가면·분장·튀는 염색을 뺀 뒤 눈으로 골랐다.
다른 나라의 패널을 만들 때는 그 낱말(예: European)로 다시 골라 아래 목록을 바꾼다.
묶음: f/m = 여/남, y/o = 24세 이하/25세 이상. 숫자 셋은 잘라 낼 자리(x, y, 한 변)."""
import io
import pathlib
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

URL = "https://www.kaggle.com/api/v1/datasets/download/selfishgene/sfhq-t2i-synthetic-faces-from-text-2-image-models/images%2Fimages%2F"
OUT = pathlib.Path(__file__).parent.parent / "artifact" / "face"
PICKS = {
    "fy": [
        ("FLUX1_schnell/0028798", 0, 0, 1024),
        ("FLUX1_schnell/0030394", 283, 70, 678),
        ("FLUX1_schnell/0032217", 0, 0, 1023),
        ("FLUX1_schnell/0041340", 0, 0, 1024),
        ("FLUX1_schnell/0056617", 25, 0, 999),
        ("FLUX1_schnell/0057209", 163, 51, 765),
        ("SDXL/0022346", 79, 0, 809),
        ("SDXL/0041295", 216, 125, 647),
        ("SDXL/0041985", 16, 0, 1008),
        ("SDXL/0050008", 237, 0, 705),
        ("FLUX1_pro/0002632", 197, 235, 623),
        ("FLUX1_schnell/0025803", 142, 3, 610),
        ("FLUX1_schnell/0031895", 0, 0, 1024),
        ("FLUX1_schnell/0035658", 70, 0, 931),
        ("FLUX1_schnell/0045079", 215, 106, 754),
        ("FLUX1_schnell/0046563", 195, 42, 710),
        ("FLUX1_schnell/0050404", 231, 147, 612),
        ("SDXL/0029413", 322, 99, 469),
        ("SDXL/0035376", 175, 94, 528),
        ("SDXL/0045156", 148, 97, 635),
        ("SDXL/0046041", 215, 167, 295),
    ],
    "fo": [
        ("FLUX1_schnell/0026808", 0, 0, 1024),
        ("FLUX1_schnell/0043957", 163, 94, 657),
        ("FLUX1_schnell/0048606", 160, 58, 773),
        ("FLUX1_schnell/0055655", 20, 0, 972),
        ("SDXL/0010948", 69, 0, 955),
        ("SDXL/0015930", 135, 56, 800),
        ("SDXL/0019404", 464, 86, 384),
        ("SDXL/0025924", 158, 57, 748),
        ("SDXL/0031066", 111, 40, 714),
        ("SDXL/0032701", 0, 0, 1024),
        ("SDXL/0039773", 30, 0, 924),
        ("SDXL/0043568", 54, 27, 941),
        ("SDXL/0043723", 274, 73, 545),
        ("SDXL/0049300", 207, 47, 576),
        ("SDXL/0049812", 127, 23, 829),
        ("FLUX1_dev/0002657", 143, 0, 836),
        ("FLUX1_dev/0007170", 73, 41, 921),
        ("FLUX1_pro/0002216", 105, 0, 919),
        ("FLUX1_pro/0002729", 303, 37, 583),
        ("FLUX1_schnell/0023164", 109, 26, 773),
        ("FLUX1_schnell/0030826", 249, 75, 627),
        ("FLUX1_schnell/0040337", 181, 53, 843),
        ("FLUX1_schnell/0044973", 139, 0, 736),
        ("FLUX1_schnell/0054204", 99, 92, 647),
        ("FLUX1_schnell/0057864", 0, 0, 1024),
        ("SDXL/0020654", 138, 13, 685),
        ("SDXL/0022384", 203, 0, 491),
        ("SDXL/0050164", 112, 31, 912),
    ],
    "my": [
        ("FLUX1_schnell/0001899", 0, 0, 1024),
        ("FLUX1_schnell/0007496", 0, 0, 1024),
        ("FLUX1_schnell/0026059", 115, 104, 741),
        ("FLUX1_schnell/0026831", 110, 23, 831),
        ("FLUX1_schnell/0033628", 224, 162, 545),
        ("FLUX1_schnell/0047249", 0, 0, 1024),
        ("SDXL/0008751", 329, 92, 569),
        ("SDXL/0019564", 154, 91, 498),
        ("SDXL/0021297", 270, 53, 640),
        ("SDXL/0022283", 185, 56, 647),
        ("SDXL/0031712", 304, 56, 428),
        ("SDXL/0034507", 233, 57, 323),
        ("SDXL/0049436", 56, 0, 787),
        ("SDXL/0050284", 365, 114, 287),
        ("FLUX1_dev/0006321", 274, 113, 657),
        ("FLUX1_schnell/0031408", 0, 0, 1024),
        ("FLUX1_schnell/0042637", 0, 0, 1024),
        ("FLUX1_schnell/0046406", 232, 15, 663),
        ("FLUX1_schnell/0048044", 0, 0, 1024),
    ],
    "mo": [
        ("FLUX1_schnell/0027012", 139, 87, 742),
        ("FLUX1_schnell/0028679", 162, 52, 736),
        ("FLUX1_schnell/0047591", 249, 76, 496),
        ("SDXL/0004604", 161, 67, 612),
        ("SDXL/0013268", 6, 0, 1018),
        ("SDXL/0042440", 130, 7, 839),
        ("SDXL/0052112", 290, 78, 535),
        ("FLUX1_pro/0001447", 0, 0, 1024),
        ("FLUX1_schnell/0000189", 174, 123, 555),
        ("FLUX1_schnell/0001338", 4, 0, 906),
        ("FLUX1_schnell/0033845", 0, 0, 987),
        ("FLUX1_schnell/0035956", 0, 0, 1024),
        ("FLUX1_schnell/0042710", 0, 0, 1024),
        ("FLUX1_schnell/0049933", 0, 0, 1024),
        ("FLUX1_schnell/0056029", 64, 0, 960),
        ("SDXL/0021146", 245, 57, 550),
        ("SDXL/0022190", 234, 30, 581),
        ("SDXL/0023566", 131, 19, 833),
        ("SDXL/0024872", 91, 0, 746),
        ("SDXL/0040780", 240, 74, 554),
    ],
}


def make(job):
    name, (src, x, y, size) = job
    path = OUT / f"{name}.webp"
    if not path.exists():
        raw = urllib.request.urlopen(URL + src.replace("/", "_image_") + ".jpg", timeout=30).read()
        Image.open(io.BytesIO(raw)).convert("RGB").crop((x, y, x + size, y + size)).resize((192, 192), Image.LANCZOS).save(path, quality=80)
    return path.stat().st_size


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    jobs = [(f"{k}{i}", v) for k, rows in PICKS.items() for i, v in enumerate(rows)]
    with ThreadPoolExecutor(6) as ex:
        sizes = list(ex.map(make, jobs))
    print({k: len(v) for k, v in PICKS.items()}, f"{len(sizes)}장, {sum(sizes) // 1024}KB. artifact/preset.js 의 faces 숫자와 맞는지 확인")
