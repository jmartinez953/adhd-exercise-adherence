.PHONY: paper

paper:
	cd paper && latexmk -pdf paper.tex
