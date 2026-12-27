import urllib.request, os
from PIL import Image

dest = r"C:\Users\dhaval\.gemini\antigravity\scratch\dhaval-portfolio\assets"
headers = {"User-Agent": "Mozilla/5.0"}

files = {
    # Profile photo from Framer
    "dhaval-portrait.jpg": "https://framerusercontent.com/images/WUISoyvf86Di6XgNGoS1a7I7YWM.jpeg?width=960&height=1280",
    # Main project visuals from Framer
    "prompt-ai-framer.png": "https://framerusercontent.com/images/F5pna3cJQt271xoP1twfGvfKHw.png?width=1600",
    "crafty-hands-framer.png": "https://framerusercontent.com/images/UThW2umxkaWxpIIxakpDopXBhRU.png?width=1600",
    "codescan-ai-framer.jpg": "https://framerusercontent.com/images/nT9mTBoP2h9YdschdGP72ovRHk.jpg?width=1280",
    "bill-lense-framer.png": "https://framerusercontent.com/images/xjCCH4YccOSTdTy5pDon37sl2os.png?width=1600",
    "soniai-framer.png": "https://framerusercontent.com/images/MDqbZbxO76xP2ZRmxyppf5kIhoU.png?width=1200",
    "summariq-framer.png": "https://framerusercontent.com/images/vumok9DcnWu3jUtE2JyjZYPUtM.png?width=412&height=917",
    # Extra showcase images from Framer
    "showcase-1.png": "https://framerusercontent.com/images/Jj1LuRRaVZdhwlAktdVu8EneIw.png?width=1400",
    "showcase-2.png": "https://framerusercontent.com/images/GZ1nKXzGwUcDD8Jauk4ltBNvk.png?width=1000",
    "showcase-3.png": "https://framerusercontent.com/images/XdoM50AAHl9zY0niMaJKtt60BJQ.png?width=1400",
    # PromptAI GitHub assets
    "promptai-og.png": "https://raw.githubusercontent.com/dhaval119/promptAi/main/public/og-image.png",
    "promptai-logo.png": "https://raw.githubusercontent.com/dhaval119/promptAi/main/public/assets/ailogo.png",
    # Cake Shop & Wix Case Study thumbs
    "cake-shop-thumb.png": "https://static.wixstatic.com/media/49ae6a_f816e4ccdde74c98b9f72bcec823a620~mv2.png/v1/fill/w_908,h_1208,al_c,q_85,enc_avif,quality_auto/1.png",
    "summariq-wix.png": "https://static.wixstatic.com/media/49ae6a_8215c43493fb4891acbbcc975cb0dde1~mv2.png/v1/crop/x_622,y_0,w_4702,h_6250/fill/w_908,h_1208,fp_0.50_0.50,q_85,enc_avif,quality_auto/SummarIQ%20(4).png",
    "codescan-wix.png": "https://static.wixstatic.com/media/49ae6a_276c3b89d6cb4ec3846e2f820f6f4c31~mv2.png/v1/fit/w_1440,h_811,q_89,enc_avif,quality_auto/49ae6a_276c3b89d6cb4ec3846e2f820f6f4c31~mv2.png",
    # Graphic designs from Wix (high-res square-ish)
    "design-01-pecan.png": "https://static.wixstatic.com/media/49ae6a_9d4227c7041c491cbbe5b22220b4139b~mv2.png/v1/crop/x_0,y_63,w_3375,h_3250/fill/w_800,h_770,fp_0.50_0.50,q_85,enc_avif,quality_auto/Pecan%20Perfection.png",
    "design-02-icecream.png": "https://static.wixstatic.com/media/49ae6a_ebddce869e8640b392b514551f662c11~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/BR.png",
    "design-03-bogo-pizza.png": "https://static.wixstatic.com/media/49ae6a_cf79f15c84b54db6910ce8383e5fb9c6~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/BOGO.png",
    "design-04-combo.png": "https://static.wixstatic.com/media/49ae6a_24ef2f6512fd40a6a1f7021b06027291~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/SUPER%20COMBO.png",
    "design-05-classic-pizza.png": "https://static.wixstatic.com/media/49ae6a_6c6f53fc9c454345a367fcaf80bc5f05~mv2.png/v1/fill/w_800,h_770,fp_0.68_0.22,q_85,enc_avif,quality_auto/BOGO%20(1).png",
    "design-06-glow.png": "https://static.wixstatic.com/media/49ae6a_02bd382bf23348a4b724a1b6d751792c~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/Visit%20Now%20www_xyz_com.png",
    "design-07-provoke.png": "https://static.wixstatic.com/media/49ae6a_152f1b01e65143e7b48373f24eeabac7~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/pizfa.png",
    "design-08-future.png": "https://static.wixstatic.com/media/49ae6a_d33483f25165432d91d8a6e272c07997~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/pizfa%20(2).png",
    "design-09-meme.png": "https://static.wixstatic.com/media/49ae6a_d3ca7df7292043feb5f658d1b1f36b84~mv2.png/v1/fill/w_800,h_770,fp_0.63_0.41,q_85,enc_avif,quality_auto/logo%20(3).png",
    "design-10-served.png": "https://static.wixstatic.com/media/49ae6a_5d72790dd4314ac49bd5ecf99a22c114~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/pizfa%20(1).png",
    "design-11-coldbrew.png": "https://static.wixstatic.com/media/49ae6a_fb2a0829ba4d48b9a61ce8c904094aa9~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/pizfa%20(3).png",
    "design-12-burger.png": "https://static.wixstatic.com/media/49ae6a_11f82ed602a24e988c1d52d8d7607528~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/BURGER.png",
    "design-13-porsche.png": "https://static.wixstatic.com/media/49ae6a_f9d7dbc2618d4d66aabd909cc08af596~mv2.png/v1/fill/w_800,h_770,al_c,q_85,enc_avif,quality_auto/ift%20(2).png",
    "design-14-client.png": "https://static.wixstatic.com/media/49ae6a_b9bc9bf31d2d4abba65de483a099f839~mv2.png/v1/fill/w_800,h_770,fp_0.49_0.58,q_85,enc_avif,quality_auto/pizfa%20(4).png",
    "design-15-spiritual.png": "https://static.wixstatic.com/media/49ae6a_42ba09531fc24147ba23fe3711a98239~mv2.png/v1/crop/x_0,y_0,w_3375,h_3249/fill/w_800,h_770,fp_0.50_0.50,q_85,enc_avif,quality_auto/Sascma%20final%20.png",
}

for name, url in files.items():
    p = os.path.join(dest, name)
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = resp.read()
        with open(p, "wb") as f:
            f.write(data)
        try:
            im = Image.open(p)
            print(f"OK {name}: {len(data)//1024}KB {im.size} {im.format}")
        except Exception as e:
            print(f"OK(noimg) {name}: {len(data)//1024}KB ({e})")
    except Exception as e:
        print(f"FAIL {name}: {e}")
