import glob
import os
import pymupdf

base = r"c:\Users\breno\OneDrive\Documentos\Projetos\Projeto_Gestao\ascendra\docs\diagramas"
for svg in glob.glob(os.path.join(base, "*.svg")):
    doc = pymupdf.open(svg)
    page = doc[0]
    pix = page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False)
    out = os.path.splitext(svg)[0] + ".png"
    pix.save(out)
    print(os.path.basename(out), pix.width, pix.height)

pdfs = glob.glob(r"C:\Users\breno\Downloads\FOLHA*.pdf")
doc = pymupdf.open(pdfs[0])
page = doc[0]
pix = page.get_pixmap(matrix=pymupdf.Matrix(2.4, 2.4), alpha=False)
folha = os.path.join(base, "folha-aprovacao.png")
pix.save(folha)
print("folha", pix.width, pix.height, "page", page.rect)
