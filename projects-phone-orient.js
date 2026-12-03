/**
 * p863: sync phone orient boot (Projekter).
 * Runs BEFORE deferred script.js so PT↔LS never depends on idle load for:
 *  - hide mindmap FIRST (nuclear + synchronous)
 *  - then swap approved mode classes (phone-portrait ↔ phone-landscape)
 *  - unlock frozen iOS no-scroll
 *  - kick main-script inject + settle forever until ReadyToReveal
 *
 * CSS orientation gates keep mindmap blank even if JS lags one frame.
 * Reveal gates still live in script.js — this file never force-paints a design.
 */
(function mskProjectsPhoneOrientSyncBoot(global) {
	'use strict';
	if (global.__mskProjectsPhoneOrientSyncBoot) return;
	global.__mskProjectsPhoneOrientSyncBoot = true;

	function phoneBand() {
		var iw = global.innerWidth || 1;
		var ih = global.innerHeight || 1;
		return Math.max(iw, ih) <= 1024 && Math.min(iw, ih) <= 640;
	}

	function devicePortrait() {
		try {
			var so = global.screen && global.screen.orientation && global.screen.orientation.type;
			if (so && String(so).indexOf('portrait') === 0) return true;
			if (so && String(so).indexOf('landscape') === 0) return false;
		} catch (e0) {}
		try {
			if (typeof global.orientation === 'number' && !isNaN(global.orientation)) {
				var a = Math.abs(global.orientation) % 180;
				if (a === 0) return true;
				if (a === 90) return false;
			}
		} catch (e1) {}
		try {
			if (global.matchMedia) {
				if (global.matchMedia('(orientation: landscape)').matches) return false;
				if (global.matchMedia('(orientation: portrait)').matches) return true;
			}
		} catch (e2) {}
		var iw = global.innerWidth || 0;
		var ih = global.innerHeight || 0;
		if (ih > iw + 16) return true;
		if (iw > ih + 16) return false;
		return null;
	}

	/** Raw / visualViewport aspect — never trust swapped EffectiveBox for reveal. */
	function rawAspect() {
		var iw = Math.round(global.innerWidth || 0);
		var ih = Math.round(global.innerHeight || 0);
		var vw = iw;
		var vh = ih;
		try {
			var vv = global.visualViewport;
			if (vv && vv.width > 40 && vv.height > 40) {
				vw = Math.round(vv.width);
				vh = Math.round(vv.height);
			}
		} catch (eVv) {}
		var sw = 0;
		var sh = 0;
		try {
			sw = Math.round((global.screen && (global.screen.width || global.screen.availWidth)) || 0);
			sh = Math.round((global.screen && (global.screen.height || global.screen.availHeight)) || 0);
		} catch (eSc) {}
		var wide = iw > ih + 16 || vw > vh + 16;
		var tall = ih > iw + 16 || vh > vw + 16;
		/* screen.* often swaps with device orientation even when inner* lag. */
		if (!wide && !tall && sw > 40 && sh > 40) {
			if (sw > sh + 16) wide = true;
			else if (sh > sw + 16) tall = true;
		}
		return { wide: wide, tall: tall, iw: iw, ih: ih, vw: vw, vh: vh };
	}

	function stripHide(el) {
		if (!el || !el.style) return;
		el.style.setProperty('opacity', '0', 'important');
		el.style.setProperty('visibility', 'hidden', 'important');
		el.style.setProperty('pointer-events', 'none', 'important');
	}

	function ensureChrome() {
		try {
			document
				.querySelectorAll(
					'body.projects-page .navbar, body.projects-page .nav-toggle, body.projects-page .nav-toggle *, body.projects-page .msk-build-stamp'
				)
				.forEach(function (el) {
					if (!el || !el.style) return;
					el.style.removeProperty('opacity');
					el.style.removeProperty('visibility');
					el.style.removeProperty('pointer-events');
					el.style.setProperty('opacity', '1', 'important');
					el.style.setProperty('visibility', 'visible', 'important');
					el.style.setProperty('pointer-events', 'auto', 'important');
				});
		} catch (eUi) {}
	}

	function unlockViewportLite() {
		try {
			var root = document.documentElement;
			var body = document.body;
			if (!body) return;
			root.classList.remove(
				'msk-projects-phone-portrait-no-scroll',
				'msk-projects-ipad-portrait-no-scroll',
				'msk-projects-ipad-landscape-no-scroll'
			);
			['position', 'width', 'height', 'max-height', 'min-height', 'inset', 'top', 'left', 'right', 'bottom', 'overflow', 'overflow-x', 'overflow-y'].forEach(
				function (p) {
					try {
						body.style.removeProperty(p);
					} catch (eB) {}
					try {
						root.style.removeProperty(p);
					} catch (eR) {}
				}
			);
			try {
				global.scrollTo(0, 0);
			} catch (eSc) {}
			try {
				void body.offsetHeight;
			} catch (eRe) {}
		} catch (eU) {}
	}

	/**
	 * Apply target mode classes immediately (device-first).
	 * Does not reveal — only prepares CSS/layout path for approved design.
	 */
	function applyTargetModeClasses(wantPortrait) {
		var root = document.documentElement;
		var c = document.querySelector('.brainstorm-container');
		if (wantPortrait) {
			root.classList.remove(
				'msk-projects-phone-landscape',
				'msk-projects-phone-ls-ref-canvas',
				'msk-projects-phone-ls-ready',
				'msk-projects-phone-aspect-ls',
				'msk-projects-phone-pt-ready'
			);
			root.classList.add(
				'msk-projects-phone-portrait',
				'msk-projects-phone-aspect-pt',
				'phone-portrait-zoom-stable'
			);
			/* no-scroll / pt-ready først efter reveal — ellers fryser iOS dims igen. */
			root.classList.remove('msk-projects-phone-portrait-no-scroll');
			if (c) {
				c.classList.add('projects-mindmap--portrait');
				c.classList.remove('projects-mindmap--phone-canvas');
				[
					'width',
					'height',
					'min-height',
					'max-width',
					'max-height',
					'left',
					'top',
					'right',
					'bottom',
					'position',
					'margin',
					'transform',
					'transform-origin',
				].forEach(function (p) {
					try {
						c.style.removeProperty(p);
					} catch (eC) {}
				});
			}
		} else {
			root.classList.remove(
				'msk-projects-phone-portrait',
				'msk-projects-phone-portrait-no-scroll',
				'phone-portrait-zoom-stable',
				'msk-projects-phone-aspect-pt',
				'msk-projects-phone-ls-ready',
				'msk-projects-phone-pt-ready'
			);
			root.classList.add('msk-projects-phone-landscape', 'msk-projects-phone-aspect-ls');
			if (c) {
				c.classList.remove('projects-mindmap--portrait', 'projects-mindmap--phone-canvas');
			}
		}
	}

	function hideMindmap() {
		var root = document.documentElement;
		/* Pending + strip ready FIRST — CSS gates blank before any mode paint. */
		root.classList.add('msk-projects-phone-orient-pending', 'msk-mindmap-booting');
		root.classList.remove(
			'msk-projects-mindmap-painted',
			'msk-projects-phone-ls-ready',
			'msk-projects-phone-pt-ready'
		);
		try {
			if (document.body) document.body.classList.remove('nav-open');
		} catch (eNav) {}
		var c = document.querySelector('.brainstorm-container');
		if (c) {
			stripHide(c);
			try {
				c.querySelectorAll('.brain, .project-node, a.project-node, .connecting-lines, .msk-portrait-ring-overlay').forEach(stripHide);
			} catch (eNodes) {}
		}
		ensureChrome();
	}

	var lastKickAt = 0;
	var kickTimer = 0;
	var pendingSince = 0;
	var kickCount = 0;
	/* p866: hard cap — forever kick while pending thrashed Safari (“gentagne problemer”). */
	var KICK_MAX = 24;
	var KICK_MS = 320;

	function stopKickLoop() {
		if (kickTimer) {
			try { global.clearInterval(kickTimer); } catch (eC) {}
			kickTimer = 0;
		}
	}

	function kickSettle(force) {
		var now = Date.now();
		if (!force && now - lastKickAt < 180) return;
		lastKickAt = now;
		kickCount += 1;
		try {
			if (typeof global.__mskInjectMainScript === 'function') global.__mskInjectMainScript();
		} catch (eInj) {}
		try {
			if (typeof global.mskProjectsPhoneOrientUnlockViewport === 'function') {
				global.mskProjectsPhoneOrientUnlockViewport();
			} else {
				unlockViewportLite();
			}
		} catch (eUn) {
			unlockViewportLite();
		}
		/* p870: aldrig re-hide når approved ready allerede er sat (cold-load blink). */
		try {
			var rootKick = document.documentElement;
			if (
				!rootKick.classList.contains('msk-projects-phone-orient-pending') &&
				(rootKick.classList.contains('msk-projects-phone-pt-ready') ||
					rootKick.classList.contains('msk-projects-phone-ls-ready'))
			) {
				stopKickLoop();
				pendingSince = 0;
				kickCount = 0;
				return;
			}
		} catch (eReady) {}
		try {
			if (typeof global.mskProjectsPhoneOrientHidePending === 'function') {
				global.mskProjectsPhoneOrientHidePending();
			}
		} catch (eHide) {}
		try {
			if (typeof global.mskProjectsScheduleOrientationRelayout === 'function') {
				global.mskProjectsScheduleOrientationRelayout();
			}
		} catch (eSched) {}
		try {
			if (typeof global.mskProjectsPhoneOrientArmWatchdog === 'function') {
				global.mskProjectsPhoneOrientArmWatchdog();
			}
		} catch (eWd) {}
		try {
			if (typeof global.mskProjectsPhoneOrientArmHealthPoll === 'function') {
				global.mskProjectsPhoneOrientArmHealthPoll();
			}
		} catch (eHp) {}
	}

	function armKickLoop() {
		if (kickTimer) return;
		kickTimer = global.setInterval(function () {
			try {
				if (!document.body || !document.body.classList.contains('projects-page')) return;
				if (!phoneBand()) return;
				var root = document.documentElement;
				if (!root.classList.contains('msk-projects-phone-orient-pending')) {
					stopKickLoop();
					pendingSince = 0;
					kickCount = 0;
					return;
				}
				if (!pendingSince) pendingSince = Date.now();
				if (kickCount >= KICK_MAX || Date.now() - pendingSince > 8000) {
					/* Stop thrash — leave pending (blank paper) rather than kill Safari. */
					stopKickLoop();
					ensureChrome();
					return;
				}
				unlockViewportLite();
				kickSettle(false);
				ensureChrome();
			} catch (eLoop) {}
		}, KICK_MS);
	}

	var lastOrientAt = 0;
	function onOrient(reason) {
		try {
			if (!phoneBand()) return;
			if (document.body && !document.body.classList.contains('projects-page')) return;
			var now = Date.now();
			/* p866: script-load must not re-hide + re-arm forever — only soft-kick settle. */
			if (reason === 'script-load') {
				kickSettle(false);
				armKickLoop();
				return;
			}
			if (reason === 'ls-without-ready') {
				/* Do not re-enter full hide cascade from resize spam. */
				if (now - lastOrientAt < 900) return;
				if (kickCount >= KICK_MAX) return;
				lastOrientAt = now;
				kickSettle(false);
				armKickLoop();
				return;
			}
			if (now - lastOrientAt < 280 && reason !== 'orientation' && reason !== 'aspect-flip' && reason !== 'boot-ls') {
				return;
			}
			lastOrientAt = now;
			var dP = devicePortrait();
			var aspect = rawAspect();
			var wantPortrait =
				dP === true || (dP !== false && aspect.tall && !aspect.wide);
			var wantLandscape =
				dP === false || (dP !== true && aspect.wide && !aspect.tall);
			if (!wantPortrait && !wantLandscape) {
				/* Unknown — still hide to avoid forbidden intermediate. */
				hideMindmap();
				pendingSince = Date.now();
				kickCount = 0;
				armKickLoop();
				kickSettle(true);
				return;
			}
			/* p863: hide BEFORE class swap — never paint new mode at opacity>0 for a frame. */
			hideMindmap();
			unlockViewportLite();
			applyTargetModeClasses(!!wantPortrait);
			hideMindmap();
			pendingSince = Date.now();
			kickCount = 0;
			armKickLoop();
			kickSettle(true);
		} catch (eOn) {}
	}

	global.mskProjectsPhoneOrientSyncOnOrient = onOrient;
	global.mskProjectsPhoneOrientRawAspectHint = rawAspect;
	global.mskProjectsPhoneOrientDevicePortrait = devicePortrait;

	/* Wire earlyHide if head boot already defined — upgrade it with class swap. */
	var prevEarly = global.mskProjectsPhoneOrientEarlyHide;
	global.mskProjectsPhoneOrientEarlyHide = function (reason) {
		onOrient(reason || 'orientation');
		if (typeof prevEarly === 'function' && prevEarly !== global.mskProjectsPhoneOrientEarlyHide) {
			try {
				/* prevEarly may re-hide; class swap already done. */
			} catch (eP) {}
		}
	};

	function bind() {
		global.addEventListener(
			'orientationchange',
			function () {
				onOrient('orientation');
			},
			true
		);
		try {
			if (global.screen && global.screen.orientation && global.screen.orientation.addEventListener) {
				global.screen.orientation.addEventListener('change', function () {
					onOrient('orientation');
				});
			}
		} catch (eSo) {}
		var lastAspect = '';
		function aspectKey() {
			var dP = devicePortrait();
			if (dP === false) return 'ls';
			if (dP === true) return 'pt';
			var a = rawAspect();
			if (a.wide) return 'ls';
			if (a.tall) return 'pt';
			return 'sq';
		}
		function onResize() {
			if (!phoneBand()) {
				lastAspect = aspectKey();
				return;
			}
			var next = aspectKey();
			if (lastAspect && next && next !== 'sq' && lastAspect !== next) {
				onOrient('aspect-flip');
			} else if (
				(next === 'ls' || (rawAspect().wide && devicePortrait() !== true)) &&
				!document.documentElement.classList.contains('msk-projects-phone-ls-ready')
			) {
				onOrient('ls-without-ready');
			}
			if (next && next !== 'sq') lastAspect = next;
		}
		lastAspect = aspectKey();
		global.addEventListener('resize', onResize, true);
		try {
			if (global.visualViewport) {
				global.visualViewport.addEventListener('resize', onResize, { passive: true });
			}
		} catch (eVv) {}
		/* Cold LS boot without ls-ready */
		if (
			phoneBand() &&
			(lastAspect === 'ls' || devicePortrait() === false) &&
			!document.documentElement.classList.contains('msk-projects-phone-ls-ready')
		) {
			onOrient('boot-ls');
		}
		/* If head already set pending (LS cold), keep kicking. */
		if (document.documentElement.classList.contains('msk-projects-phone-orient-pending')) {
			armKickLoop();
			kickSettle(true);
		}
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', bind);
	} else {
		bind();
	}
})(typeof window !== 'undefined' ? window : this);
