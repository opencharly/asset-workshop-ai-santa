# make final MUSIC=path/to/any.mp3 [PROJECT=demo]
PROJECT ?= .
PY := $(if $(wildcard .venv/bin/python),.venv/bin/python,python3)
RUN = $(PY) src/$(1).py "$(MUSIC)" --project "$(PROJECT)"

.PHONY: setup check analyze plan stills preview final test clean need-music music
setup:      ; ./setup.sh
check:      ; ./setup.sh --check
music:      ; ./get-music.sh
need-music: ; @test -n "$(MUSIC)" || { echo "STOP: say which music, e.g. make final MUSIC=assets/song.mp3"; exit 1; }
analyze: need-music
	@$(call RUN,analyze)
plan: analyze
	@$(call RUN,match)
	@$(call RUN,compile)
stills: plan
	@$(call RUN,layers)
	@$(call RUN,stills)
preview final: plan
	@$(call RUN,layers)
	@$(call RUN,render) --quality $@
	@$(call RUN,mux) --quality $@
	@$(call RUN,verify) --quality $@
test:       ; $(PY) -m pytest -q tests
clean:      ; rm -rf "$(PROJECT)/build"
