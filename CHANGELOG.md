# Changelog

## [0.4.3](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.4.2...posti-mcp-app-v0.4.3) (2026-12-27)


### Bug Fixes

* the function that sends requests is given back when an answer ends ([#16](https://github.com/chenhunghan/posti-mcp-app/issues/16)) ([635cd2f](https://github.com/chenhunghan/posti-mcp-app/commit/635cd2f93f315b7462453f478cefd9776928eac6))

## [0.4.2](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.4.1...posti-mcp-app-v0.4.2) (2026-12-26)


### Bug Fixes

* **muse:** leave the list of tools to the server ([#14](https://github.com/chenhunghan/posti-mcp-app/issues/14)) ([29d0e8c](https://github.com/chenhunghan/posti-mcp-app/commit/29d0e8cfc5950486ebd43d995133771c759917f6))

## [0.4.1](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.4.0...posti-mcp-app-v0.4.1) (2026-12-25)


### Bug Fixes

* a refusal counts as soon as it begins, also when the rest is lost ([#12](https://github.com/chenhunghan/posti-mcp-app/issues/12)) ([53246b4](https://github.com/chenhunghan/posti-mcp-app/commit/53246b4bec02f684d77a05075ad2a737ef79a45b))

## [0.4.0](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.3.1...posti-mcp-app-v0.4.0) (2026-12-25)


### Features

* ask Posti from Finland ([#10](https://github.com/chenhunghan/posti-mcp-app/issues/10)) ([d605fe9](https://github.com/chenhunghan/posti-mcp-app/commit/d605fe94787477788e2c7c8dec16724311035c5f))

## [0.3.1](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.3.0...posti-mcp-app-v0.3.1) (2026-12-25)


### Bug Fixes

* keep working when the first visitor leaves while the encryption key loads ([be7a09e](https://github.com/chenhunghan/posti-mcp-app/commit/be7a09ed92ac4576420dde8d9febed59cbc87a26))

## [0.3.0](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.2.0...posti-mcp-app-v0.3.0) (2026-12-25)


### Features

* assistants can follow your parcels in routines, and look by themselves when it helps ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))


### Bug Fixes

* a delivered parcel stays in the list for 14 days, also when Posti shows no events for it ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a long list with many parcels that Posti doesn't know no longer loses the last ones ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a parcel that you look up and then save shows what's new, and keeps its last pickup day ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a payment whose amount is empty is no longer said to be 0.00 ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a pickup point that closes after midnight is no longer said to be closed for the day ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a saved code that finds several parcels says what's new too ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a saved parcel isn't deleted without asking Posti when you haven't asked for 90 days ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* a waiting time that ends on another day is said with its day ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* after a reset, an assistant that's open no longer shows the deleted parcels, and goes on working ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* an estimate of several days is told with its last day ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* at most 20 codes in any minute and 400 in any day, as promised ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* one or two parcels that Posti answers strangely no longer keep the others from being asked about ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* only news that you were shown counts as told ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* the list no longer says that nothing needs you when it doesn't know ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* when a code finds more than three parcels, one that waits for you is no longer left out ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* when Posti can't be asked, looking a parcel up says why the answer is older ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* when Posti doesn't say whether something is paid, the answer says that too ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))
* while another assistant keeps Posti busy, you hear that a parcel was saved, and what's known of the others ([4569726](https://github.com/chenhunghan/posti-mcp-app/commit/4569726ad6e4f577e547034b1a9abed317c44031))

## [0.2.0](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.1.1...posti-mcp-app-v0.2.0) (2026-12-23)


### Features

* show at once that a pressed button's answer is on its way ([#4](https://github.com/chenhunghan/posti-mcp-app/issues/4)) ([3391ec2](https://github.com/chenhunghan/posti-mcp-app/commit/3391ec21e12f31893a42fedab4fce755582a6738))


### Bug Fixes

* let assistants use the newest protocol on Cloudflare too ([3391ec2](https://github.com/chenhunghan/posti-mcp-app/commit/3391ec21e12f31893a42fedab4fce755582a6738))
* tell Muse that access is renewed at the token address too ([3391ec2](https://github.com/chenhunghan/posti-mcp-app/commit/3391ec21e12f31893a42fedab4fce755582a6738))

## [0.1.1](https://github.com/chenhunghan/posti-mcp-app/compare/posti-mcp-app-v0.1.0...posti-mcp-app-v0.1.1) (2026-12-23)


### Documentation

* make the project easier to find, and list releases in the MCP registry ([#2](https://github.com/chenhunghan/posti-mcp-app/issues/2)) ([5e9e0bd](https://github.com/chenhunghan/posti-mcp-app/commit/5e9e0bd592ffd88890f53b8d5afa97500b678145))

## 0.1.0 (2026-12-23)


### Features

* a probe that shows how Posti's answer about a parcel is built ([7475614](https://github.com/chenhunghan/posti-mcp-app/commit/74756143a6937088871e96346f7261b9364e40b7))
* follow parcels by tracking code from an assistant on the same computer ([4616095](https://github.com/chenhunghan/posti-mcp-app/commit/4616095b6065e5cd6a8f8f2e2c9117666f2b7613))
* the same in a person's own Cloudflare account, behind a PIN ([ef26a7a](https://github.com/chenhunghan/posti-mcp-app/commit/ef26a7abb41fde52aeb099e9adfa38a5afecbe82))
* updates for people's own copies, and how to use it ([c520065](https://github.com/chenhunghan/posti-mcp-app/commit/c5200658a7ac8a0f449ac364cae87b915ee40f88))
