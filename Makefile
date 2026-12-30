# This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
#
# Builds dist/, the whole site as static files. The same folder is served on your own computer and by Cloudflare Workers.
# Make only decides what must run, and in which order. The work is done by scripts that also run alone.
#
#   make            build dist/
#   make serve      build it, then serve it at http://localhost:8080
#   make TEMPLATE=../my-railways serve    the same, with the railways of a folder of your own
#   make help       the other targets

NODE ?= node
PORT ?= 8080
# A folder like template/, such as one in a repository of your own. Its railways are added to ours.
TEMPLATE ?=

# The engine takes minutes to build, so it is built only when something that it is made from has changed.
ENGINE := artifacts/browser/built.txt
SOURCES := $(foreach depth,* */* */*/* */*/*/*,$(wildcard src/$(depth)))
ENGINE_SOURCES := $(foreach file,$(filter %.cs %.csproj %.html,$(SOURCES)),$(if $(or $(findstring /obj/,$(file)),$(findstring /bin/,$(file))),,$(file)))

.PHONY: site content engine tools ultra serve check clean help
.DELETE_ON_ERROR:

site: content $(ENGINE) web/assets/surfaces
	$(NODE) scripts/build-site.mjs

# Generates the loadable railways from template/.
content:
	$(NODE) tools/make-railways.mjs $(if $(TEMPLATE),--template "$(TEMPLATE)")

engine: $(ENGINE)

$(ENGINE): $(ENGINE_SOURCES) Directory.Build.props global.json upstream/replaced-files.json
	$(NODE) scripts/setup.mjs
	$(NODE) scripts/build-engine.mjs

web/assets/surfaces:
	$(NODE) tools/fetch-assets.mjs

ultra:
	$(NODE) tools/fetch-assets.mjs --quality ultra

tools:
	$(NODE) scripts/install-dotnet.mjs

serve: site
	$(NODE) serve.mjs --port $(PORT)

check: node_modules
	npm run check

node_modules: package-lock.json
	npm ci

clean:
	$(NODE) scripts/clean.mjs

help:
	@echo make: build dist/, the whole site as static files
	@echo make serve: build it, then serve it at http://localhost:$(PORT). PORT=9000 uses another port
	@echo make content: generate content/ from template/
	@echo make TEMPLATE=folder: the same with railways of your own, from a folder like template/
	@echo make engine: build the engine, if something it is made from has changed
	@echo make tools: put the .NET SDK that the engine needs into .dotnet/, if there is none
	@echo make ultra: fetch larger pictures for a strong graphics card. Then run make again
	@echo make check: run what a pull request must pass
	@echo make clean: remove what make has built
