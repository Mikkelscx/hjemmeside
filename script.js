// Bogsiden i åbningen må ikke tage sit eget menu-lag med (menuen på siden bliver).
try {
	if (new URLSearchParams(window.location.search).has('book')) {
		document.documentElement.classList.add('home-book-preview');
	}
} catch (_) {}

/* Preview-iframes må aldrig køre page-turn / peels (crash-sikring Safari + Chrome). */
try {
	const __mskQs = new URLSearchParams(window.location.search || '');
	if (__mskQs.has('preview') || __mskQs.has('phonePage')) {
		document.documentElement.classList.add('transition-preview');
	}
} catch (_) {}

/** Befri iframe-hukommelse før remove — ellers kan Mobile Safari/Chrome crashe ved gentagne peels. */
function mskNukeIframe(fr) {
	if (!fr) return;
	try { fr.onload = null; } catch (_) {}
	try { fr.onerror = null; } catch (_) {}
	try { fr.removeAttribute('srcdoc'); } catch (_) {}
	try { fr.src = 'about:blank'; } catch (_) {}
	try { fr.remove(); } catch (_) {}
}
function mskNukeTransitionTree(root) {
	if (!root) return;
	try {
		root.querySelectorAll('iframe').forEach(mskNukeIframe);
	} catch (_) {}
	try { root.remove(); } catch (_) {}
}

// Visual Viewport API: match JS layout to the visible area (mobile Safari toolbar, pinch-zoom, etc.).
function mskViewportSize() {
	try {
		const vv = window.visualViewport;
		const w = vv && vv.width > 0 ? vv.width : window.innerWidth;
		const h = vv && vv.height > 0 ? vv.height : window.innerHeight;
		return { w, h };
	} catch {
		return { w: window.innerWidth, h: window.innerHeight };
	}
}

/** Projects “kort landscape” — samme logik som CSS (max-width 1024px, max-height 520px, bred>kort). Én kilde = mindre drift mellem browsere. */
const MSK_PROJECTS_LANDSCAPE_MAX_W = 1024;
const MSK_PROJECTS_LANDSCAPE_MAX_H = 520;
/** Skal matche `--projectsLandscapeFit` i kort mobil-landscape (styles.css). Bruges til layout-rx så ringen fylder bredden efter `scale()`. */
/* Telefon/kort landskab: p461 — p460-højde + mere bredde (stadig under p457-clip). */
const MSK_PROJECTS_LANDSCAPE_FIT = 0.88;
/**
 * Godkendt phone-LS reference: iPhone 14 Pro Max landscape (DevTools 932×430).
 * Andre modeller skalerer compositionen så den ligner denne reference.
 */
const MSK_PHONE_LS_REF_W = 932;
const MSK_PHONE_LS_REF_H = 430;
/**
 * Godkendt phone-portræt reference: iPhone 14 Pro Max portrait (DevTools 430×932).
 * Alle telefoner layoutes i dette rum og scales — samme look som designet i DevTools.
 */
const MSK_PHONE_PT_REF_W = 430;
const MSK_PHONE_PT_REF_H = 932;
try {
	window.MSK_PHONE_PT_REF_W = MSK_PHONE_PT_REF_W;
	window.MSK_PHONE_PT_REF_H = MSK_PHONE_PT_REF_H;
} catch (_) {}

/** iPad Pro 13" landskab er 1376px. Over 1366 faldt den ellers over i computer-ellipsen. */
const MSK_PROJECTS_TABLET_LONG_MAX_PX = 1400;
/** iPad landskab: træk hele mindmap (hjernen + noder + streger) lidt op */
const MSK_PROJECTS_IPAD_LS_LAYOUT_UP_PX = 58;
/** iPad landskab: hold mindmap centreret (ikke skubbet i kanten — Brainfarts skal have luft) */
const MSK_PROJECTS_IPAD_LS_LAYOUT_LEFT_PX = 0;
/** Telefon landskab: ryk hele ellipse-mindmap mod venstre (px i layout-rum @ ref 932) */
const MSK_PROJECTS_PHONE_LS_LAYOUT_LEFT_PX = 44;

/**
 * Synlig phone-LS viewport til scale.
 * Primært layout/inner — visualViewport kun hvis klart mindre (Safari-chrome),
 * ellers bliver mindmap for lille med tom papir op/ned og uudnyttet længde.
 */
function mskProjectsPhoneLandscapeUsableBox() {
	const box = mskProjectsLayoutViewportBox();
	let w = Math.max(1, box.w);
	let h = Math.max(1, box.h);
	try {
		const iw = Math.round(window.innerWidth || 0);
		const ih = Math.round(window.innerHeight || 0);
		if (iw > 0) w = Math.max(w, iw);
		if (ih > 0) h = Math.max(h, ih);
	} catch (_) {}
	try {
		const vv = window.visualViewport;
		/* Under browser-zoom krymper VV — må IKKE ændre usable box (ellers “bevæger” designet sig). */
		const zoomed =
			(typeof vv.scale === 'number' && vv.scale > 1.015) ||
			!!(document.documentElement && document.documentElement.classList.contains('msk-browser-zoom-active'));
		if (!zoomed && vv && vv.width > 40 && vv.height > 40) {
			const vw = Math.round(vv.width);
			const vh = Math.round(vv.height);
			/* Bredde (længde): behold layout/inner — VV kun hvis chrome æder markant. */
			if (vw > 0 && vw < w * 0.9) w = vw;
			/* Højde: altid synlig VV, så top/bund ikke klippes. */
			if (vh > 0) h = Math.min(h, vh);
		}
	} catch (_) {}
	return { w: Math.max(1, w), h: Math.max(1, h) };
}

/**
 * Phone LS scale X/Y.
 * Godkendt composition er 14 Pro Max-ref (932×430) @ ~0.88 — men hand-drawn
 * ringe/ovaler overshooter canvas, så fit caps strammes til viewport-contain
 * (ellers klippes REPOP/TWISTER/Brainfarts ved overflow:hidden, også efter PT→LS).
 */
function mskComputeProjectsPhoneLandscapeFitXY(w, h) {
	const iw = Math.max(1, w || MSK_PHONE_LS_REF_W);
	const ih = Math.max(1, h || MSK_PHONE_LS_REF_H);
	const byW = iw / MSK_PHONE_LS_REF_W;
	const byH = ih / MSK_PHONE_LS_REF_H;
	const nip = 0.985;
	const refFitRatio = 0.95;
	/* Safe contain vs. målte ring-overshoots @ 932×430 (fit 0.867/0.78 klippede). */
	const safeX = 0.8;
	const safeY = 0.68;
	let fitX = MSK_PROJECTS_LANDSCAPE_FIT * byW;
	fitX = Math.max(0.72, Math.min(0.98, fitX));
	fitX *= nip;
	fitX = Math.max(0.7, Math.min(0.98, fitX));
	const maxFitX = Math.min(iw / MSK_PHONE_LS_REF_W, safeX * byW);
	if (Number.isFinite(maxFitX) && maxFitX > 0.05 && fitX > maxFitX) {
		fitX = maxFitX;
	}
	let fitY = fitX * refFitRatio;
	const maxFitY = Math.min((ih * 0.78) / MSK_PHONE_LS_REF_H, safeY * byH);
	if (Number.isFinite(maxFitY) && maxFitY > 0.05 && fitY > maxFitY) {
		fitY = maxFitY;
	}
	fitX = Math.max(0.6, Math.min(0.98, fitX));
	fitY = Math.max(0.55, Math.min(0.98, fitY));
	return { fitX, fitY };
}

function mskComputeProjectsPhoneLandscapeFit(w, h) {
	return mskComputeProjectsPhoneLandscapeFitXY(w, h).fitX;
}

/** Aktiv phone-LS fitX (CSS var). */
function mskProjectsPhoneLandscapeFitNow() {
	try {
		const el =
			document.querySelector('.brainstorm-container') || document.documentElement;
		const v = parseFloat(getComputedStyle(el).getPropertyValue('--projectsLandscapeFit') || '');
		if (Number.isFinite(v) && v > 0.05) return v;
	} catch (_) {}
	try {
		const { w, h } = mskProjectsPhoneLandscapeUsableBox();
		return mskComputeProjectsPhoneLandscapeFitXY(w, h).fitX;
	} catch (_) {
		return MSK_PROJECTS_LANDSCAPE_FIT;
	}
}

function mskProjectsPhoneLandscapeFitYNow() {
	try {
		const el =
			document.querySelector('.brainstorm-container') || document.documentElement;
		const v = parseFloat(getComputedStyle(el).getPropertyValue('--projectsLandscapeFitY') || '');
		if (Number.isFinite(v) && v > 0.05) return v;
	} catch (_) {}
	try {
		const { w, h } = mskProjectsPhoneLandscapeUsableBox();
		return mskComputeProjectsPhoneLandscapeFitXY(w, h).fitY;
	} catch (_) {
		return MSK_PROJECTS_LANDSCAPE_FIT;
	}
}

/**
 * getBoundingClientRect er i skærm-px EFTER container scale(X,Y).
 * Ring-mål i ref-canvas: del med fitX / fitY hver for sig.
 */
function mskPhoneLsClientSizeToLocal(w, h) {
	const fx = mskProjectsPhoneLandscapeFitNow();
	const fy = mskProjectsPhoneLandscapeFitYNow();
	const sx = fx > 0.05 ? fx : 1;
	const sy = fy > 0.05 ? fy : 1;
	return {
		w: Math.max(1, (Number(w) || 0) / sx),
		h: Math.max(1, (Number(h) || 0) / sy),
	};
}

/** Aktiv phone-PT fit (CSS var / beregnet). */
function mskProjectsPhonePortraitFitNow() {
	try {
		const el =
			document.querySelector('.brainstorm-container') || document.documentElement;
		const v = parseFloat(getComputedStyle(el).getPropertyValue('--projectsPortraitFit') || '');
		if (Number.isFinite(v) && v > 0.05) return v;
	} catch (_) {}
	try {
		const v = parseFloat(
			document.documentElement.style.getPropertyValue('--projectsPortraitFit') || ''
		);
		if (Number.isFinite(v) && v > 0.05) return v;
	} catch (_) {}
	try {
		const usable = mskProjectsPhonePortraitUsableBox();
		const design = mskProjectsPhonePortraitDesignBox();
		let fit = Math.min(usable.w / design.w, usable.h / design.h);
		if (!Number.isFinite(fit) || fit <= 0) fit = 1;
		fit = Math.max(0.7, Math.min(1, fit));
		if (fit < 0.995) fit = Math.max(0.7, fit * 0.985);
		return fit;
	} catch (_) {
		return 1;
	}
}

/** Skærm-px → design-px under phone-PT ref-canvas scale. */
function mskPhonePtClientSizeToLocal(w, h) {
	const s = mskProjectsPhonePortraitFitNow();
	const sx = s > 0.05 ? s : 1;
	return {
		w: Math.max(1, (Number(w) || 0) / sx),
		h: Math.max(1, (Number(h) || 0) / sx),
	};
}

/**
 * Design-grid (cx,cy i 430×932) → client-px via scaled container AABB.
 * cr.left+gx er FORKERT når fit≠1 (Safari) — brug proportion af cr.
 */
function mskPhonePtDesignToClient(gx, gy, containerRect) {
	const cr = containerRect;
	const dw = MSK_PHONE_PT_REF_W;
	const dh = MSK_PHONE_PT_REF_H;
	if (!cr || !(cr.width > 10) || !(cr.height > 10)) {
		return { x: gx, y: gy };
	}
	return {
		x: cr.left + (gx / dw) * cr.width,
		y: cr.top + (gy / dh) * cr.height,
	};
}

function mskClearProjectsPhoneLandscapeRefCanvas() {
	try {
		document.documentElement.classList.remove('msk-projects-phone-ls-ref-canvas');
		document.documentElement.style.removeProperty('--projectsLandscapeFit');
		document.documentElement.style.removeProperty('--projectsLandscapeFitY');
		document.documentElement.style.removeProperty('--phone-ls-ref-w');
		document.documentElement.style.removeProperty('--phone-ls-ref-h');
	} catch (_) {}
	try {
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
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
			'z-index',
			'visibility',
			'opacity',
		].forEach((p) => {
			try {
				container.style.removeProperty(p);
			} catch (_) {}
		});
		container.style.removeProperty('--projectsLandscapeFit');
		container.style.removeProperty('--projectsLandscapeFitY');
	} catch (_) {}
}

/** Frys phone-LS composition under browser-zoom — ellers omskaleres/flyttes designet. */
let mskPhoneLsFitFreeze = null;

function mskSyncProjectsPhoneLandscapeFit() {
	try {
		/* Kun Projekter — må ikke sætte phone-LS ref-canvas på Om mig/Kontakt */
		const onProjects =
			!!(document.body && document.body.classList && document.body.classList.contains('projects-page'));
		if (!onProjects || !mskIsProjectsPhoneLandscapeViewport()) {
			mskPhoneLsFitFreeze = null;
			mskClearProjectsPhoneLandscapeRefCanvas();
			return MSK_PROJECTS_LANDSCAPE_FIT;
		}
		let zoomed = false;
		try {
			zoomed = !!mskIsBrowserPageZoomed();
		} catch (_) {}
		let fitX;
		let fitY;
		let cx;
		let cy;
		if (zoomed && mskPhoneLsFitFreeze) {
			fitX = mskPhoneLsFitFreeze.fitX;
			fitY = mskPhoneLsFitFreeze.fitY;
			cx = mskPhoneLsFitFreeze.cx;
			cy = mskPhoneLsFitFreeze.cy;
		} else {
			/* Samme centrering/scale som før zoom-fix — VV kun uden zoom. */
			const { w, h } = mskProjectsPhoneLandscapeUsableBox();
			let hFit = h;
			try {
				const vv = window.visualViewport;
				if (!zoomed && vv && vv.height > 40 && !(typeof vv.scale === 'number' && vv.scale > 1.015)) {
					hFit = Math.min(hFit, Math.round(vv.height));
				}
			} catch (_) {}
			({ fitX, fitY } = mskComputeProjectsPhoneLandscapeFitXY(w, hFit));
			cx = w / 2;
			cy = hFit / 2;
			try {
				const vv = window.visualViewport;
				if (
					!zoomed &&
					vv &&
					vv.width > 40 &&
					vv.height > 40 &&
					!(typeof vv.scale === 'number' && vv.scale > 1.015)
				) {
					cx = vv.offsetLeft + vv.width / 2;
					cy = vv.offsetTop + vv.height / 2;
				}
			} catch (_) {}
			/* Freeze kun uden zoom — undgå at VV-krymp overskriver den godkendte position. */
			if (!zoomed) mskPhoneLsFitFreeze = { fitX, fitY, cx, cy };
			else if (!mskPhoneLsFitFreeze) mskPhoneLsFitFreeze = { fitX, fitY, cx, cy };
		}
		const sFitX = String(Math.round(fitX * 1000) / 1000);
		const sFitY = String(Math.round(fitY * 1000) / 1000);
		const root = document.documentElement;
		root.classList.add('msk-projects-phone-ls-ref-canvas');
		root.style.setProperty('--projectsLandscapeFit', sFitX);
		root.style.setProperty('--projectsLandscapeFitY', sFitY);
		root.style.setProperty('--phone-ls-ref-w', `${MSK_PHONE_LS_REF_W}px`);
		root.style.setProperty('--phone-ls-ref-h', `${MSK_PHONE_LS_REF_H}px`);
		const container = document.querySelector('.brainstorm-container');
		if (container) {
			container.style.setProperty('width', `${MSK_PHONE_LS_REF_W}px`, 'important');
			container.style.setProperty('height', `${MSK_PHONE_LS_REF_H}px`, 'important');
			container.style.setProperty('min-height', `${MSK_PHONE_LS_REF_H}px`, 'important');
			container.style.setProperty('max-width', `${MSK_PHONE_LS_REF_W}px`, 'important');
			container.style.setProperty('max-height', `${MSK_PHONE_LS_REF_H}px`, 'important');
			container.style.setProperty('position', 'fixed', 'important');
			container.style.setProperty('left', `${Math.round(cx)}px`, 'important');
			container.style.setProperty('top', `${Math.round(cy)}px`, 'important');
			container.style.setProperty('right', 'auto', 'important');
			container.style.setProperty('bottom', 'auto', 'important');
			container.style.setProperty('margin', '0', 'important');
			container.style.setProperty('z-index', '5', 'important');
			/* Aldrig inline opacity/visibility her — CSS + ls-ready/pending styrer synlighed.
			 * (Inline !important flash’ede REPOP+NATURLI under PT→LS.) */
			try {
				container.style.removeProperty('opacity');
				container.style.removeProperty('visibility');
				container.style.removeProperty('pointer-events');
			} catch (_) {}
			if (root.classList.contains('msk-projects-phone-orient-pending')) {
				container.style.setProperty('opacity', '0', 'important');
				container.style.setProperty('visibility', 'hidden', 'important');
				container.style.setProperty('pointer-events', 'none', 'important');
			}
			container.style.setProperty('--projectsLandscapeFit', sFitX);
			container.style.setProperty('--projectsLandscapeFitY', sFitY);
			container.style.setProperty(
				'transform',
				`translate(-50%, -50%) scale(${sFitX}, ${sFitY})`,
				'important'
			);
			container.style.setProperty('transform-origin', 'center center', 'important');
		}
		return fitX;
	} catch (_) {
		return MSK_PROJECTS_LANDSCAPE_FIT;
	}
}
try {
	window.mskSyncProjectsPhoneLandscapeFit = mskSyncProjectsPhoneLandscapeFit;
	window.mskComputeProjectsPhoneLandscapeFit = mskComputeProjectsPhoneLandscapeFit;
	window.mskClearProjectsPhoneLandscapeRefCanvas = mskClearProjectsPhoneLandscapeRefCanvas;
} catch (_) {}

/**
 * Ét stabilt mål for layout (afrundet heltal) — documentElement.client*, ikke visualViewport.
 * Bruges til mindmap-ellipse, breakpoint-lignende checks og --vh på projekter så design ikke “ånder” med Safari-UI.
 */
function mskProjectsLayoutViewportBox() {
	try {
		const de = document.documentElement;
		const w = Math.round(Math.max(1, de.clientWidth || window.innerWidth || 0));
		const h = Math.round(Math.max(1, de.clientHeight || window.innerHeight || 0));
		return { w, h };
	} catch {
		return {
			w: Math.round(Math.max(1, window.innerWidth || 0)),
			h: Math.round(Math.max(1, window.innerHeight || 0)),
		};
	}
}

/** Tillad browser-zoom (pinch / ctrl+scroll) — bruges hvor vi ellers blokerer touchmove/wheel mod scroll. */
function mskAllowBrowserZoomGesture(e) {
	try {
		if (!e) return false;
		if (e.type === 'touchstart' || e.type === 'touchmove') {
			if (e.touches && e.touches.length > 1) return true;
		}
		if (e.type === 'wheel' && (e.ctrlKey || e.metaKey)) return true;
	} catch (_) {}
	return false;
}

/** Side er zoomet ind — tillad pan/scroll i alle retninger. */
function mskIsBrowserPageZoomed() {
	try {
		const vv = window.visualViewport;
		if (vv) {
			if (typeof vv.scale === 'number' && vv.scale > 1.015) return true;
			const lw = document.documentElement.clientWidth || window.innerWidth || 0;
			const lh = document.documentElement.clientHeight || window.innerHeight || 0;
			if (vv.width > 0 && vv.height > 0 && (vv.width < lw - 2 || vv.height < lh - 2)) return true;
		}
	} catch (_) {}
	return false;
}

function mskSyncBrowserZoomPanMode() {
	try {
		const zoomed = !!mskIsBrowserPageZoomed();
		const onProjects =
			!!(document.body && document.body.classList && document.body.classList.contains('projects-page'));
		const phoneLs =
			onProjects &&
			(!!(typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport()) ||
				document.documentElement.classList.contains('msk-projects-phone-landscape') ||
				document.documentElement.classList.contains('msk-projects-phone-ls-ref-canvas'));
		/*
		 * Phone landscape: brug KUN native browser-zoom (forstørrelse).
		 * Zoom-active unlocker scroll/position og får mindmap til at “bevæge sig” — det må ikke ske.
		 */
		document.documentElement.classList.toggle('msk-browser-zoom-active', zoomed && !phoneLs);
		if (phoneLs) {
			document.documentElement.classList.remove('msk-browser-zoom-active');
			if (typeof mskSyncProjectsPhoneLandscapeFit === 'function') mskSyncProjectsPhoneLandscapeFit();
		} else if (!onProjects) {
			/* Ryd projects-LS klasser der kan have lækket til Om mig/Kontakt */
			try {
				mskClearProjectsPhoneLandscapeRefCanvas();
				document.documentElement.classList.remove('msk-projects-phone-landscape');
			} catch (_) {}
		}
	} catch (_) {}
}

/** Synlig viewport til mindmap (inner* + visualViewport) — vigtig i iPad DevTools landskab. */
function mskProjectsVisibleViewportPx() {
	try {
		if (
			document.body &&
			document.body.classList.contains('projects-page') &&
			mskIsProjectsTabletLandscapeViewport()
		) {
			const dim = mskProjectsTabletLandscapeLayoutPx();
			return { w: dim.w, h: dim.h };
		}
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));
		if (
			document.body &&
			document.body.classList.contains('projects-page') &&
			(mskIsProjectsPhonePortraitViewport() ||
				document.documentElement.classList.contains('msk-projects-phone-portrait') ||
				mskIsProjectsTabletPortraitViewport() ||
				document.documentElement.classList.contains('msk-projects-ipad-portrait'))
		) {
			return { w: iw, h: ih };
		}
		const vv = window.visualViewport;
		if (vv && vv.width >= 200 && vv.height >= 200) {
			return {
				w: Math.round(Math.max(1, Math.min(iw, vv.width))),
				h: Math.round(Math.max(1, Math.min(ih, vv.height))),
			};
		}
		const lv = mskProjectsLayoutViewportBox();
		return {
			w: Math.round(Math.max(1, Math.min(iw, lv.w))),
			h: Math.round(Math.max(1, Math.min(ih, lv.h))),
		};
	} catch {
		return mskProjectsLayoutViewportBox();
	}
}

/**
 * Chrome DevTools (mobil-emulering): `visualViewport.height` kan fejlagtigt blive den **smalle** dimension (~414px),
 * så `--vh` sættes til bredden i stedet for højden → sider med `min-height: var(--vh)` kollapser og spacing ser “død” ud.
 * Falder tilbage til layout-viewport (documentElement.client*), samme stabile kilde som på projekter-siden.
 */
function mskSanitizedViewportSize() {
	try {
		const visual = mskViewportSize();
		const layout = mskProjectsLayoutViewportBox();
		let w = visual.w;
		let h = visual.h;
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));

		/* Layout vs. visual: vv.height kan være den smalle kant */
		if (
			layout.w > 0 &&
			layout.h > 0 &&
			h > 0 &&
			w > 0 &&
			h <= layout.w + 2 &&
			layout.h > layout.w + 8
		) {
			w = layout.w;
			h = layout.h;
		}

		/*
		 * Chrome DevTools mobil-emulering: både visualViewport.height og documentElement.clientHeight
		 * kan være ~414 (bredden), mens window.innerHeight er korrekt (~896). Uden dette forbliver --vh = 414.
		 */
		if (ih > iw + 24 && h <= iw + 4 && ih > h + 32) {
			w = iw;
			h = ih;
		}
		return { w, h };
	} catch {
		return mskViewportSize();
	}
}

function mskIsProjectsShortLandscapeViewport() {
	try {
		/* Enhed i portræt: aldrig “kort landscape” — ellers LS→PT forbliver skjult (stuck 932×430). */
		try {
			if (
				document.body &&
				document.body.classList.contains('projects-page') &&
				mskDeviceOrientationIsPortrait() === true
			) {
				return false;
			}
		} catch (_) {}
		/* Samme breakpoint som CSS (short landscape + --projectsLandscapeFit), så JS og styles matcher altid. */
		if (window.matchMedia) {
			const mqA = window.matchMedia(
				'(max-width: 1024px) and (max-height: 520px) and (orientation: landscape)'
			);
			const mqB = window.matchMedia(
				'(max-width: 1024px) and (max-height: 520px) and (min-aspect-ratio: 1/1)'
			);
			/* mqB alene må ikke vinde når enheden er portræt (stuck LS-dims). */
			if (mqA && mqA.matches) return true;
			if (mqB && mqB.matches && mskDeviceOrientationIsPortrait() !== true) return true;
		}
		/* iOS stuck: orientation landskab men innerHeight stadig >520 — brug effektive dims. */
		try {
			if (document.body && document.body.classList.contains('projects-page')) {
				const deviceP = mskDeviceOrientationIsPortrait();
				if (deviceP === false) {
					const box = mskProjectsPhoneOrientEffectiveBox();
					const longSide = Math.max(box.w, box.h);
					const shortSide = Math.min(box.w, box.h);
					if (
						longSide <= MSK_PROJECTS_LANDSCAPE_MAX_W &&
						shortSide <= MSK_PROJECTS_LANDSCAPE_MAX_H
					) {
						return true;
					}
				}
			}
		} catch (_) {}
		/* Fallback: inner* kort/lang (fx uden matchMedia) */
		let iw = Math.round(Math.max(1, window.innerWidth || 0));
		let ih = Math.round(Math.max(1, window.innerHeight || 0));
		if (iw < 2 || ih < 2) {
			const b = mskProjectsLayoutViewportBox();
			iw = Math.max(1, b.w);
			ih = Math.max(1, b.h);
		}
		const longSide = Math.max(iw, ih);
		const shortSide = Math.min(iw, ih);
		if (shortSide >= longSide) return false;
		/* Kun landskab — 375×667 portræt må ikke matche “kort landscape” */
		if (iw <= ih + 16) return false;
		if (longSide > MSK_PROJECTS_LANDSCAPE_MAX_W || shortSide > MSK_PROJECTS_LANDSCAPE_MAX_H) return false;
		return true;
	} catch (_) {
		return false;
	}
}

/**
 * Projekter: iPad / tablet portræt (641–1024px) — samme lodrette skitse-grid som mobil.
 * Skal matche CSS (burger + mindmap portrait-styling).
 */
function mskIsProjectsTabletPortraitViewport() {
	try {
		if (mskIsProjectsTabletLandscapeViewport()) return false;
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));
		const longSide = Math.max(iw, ih);
		const shortSide = Math.min(iw, ih);
		const inTabletBand = longSide >= 1024 && longSide <= MSK_PROJECTS_TABLET_LONG_MAX_PX && shortSide >= 600;
		let portraitMq = ih > iw + 16;
		try {
			if (window.matchMedia) {
				portraitMq =
					!!(
						window.matchMedia('(orientation: portrait)').matches ||
						window.matchMedia('(max-aspect-ratio: 1/1)').matches
					) || (ih > iw + 16 && !window.matchMedia('(orientation: landscape)').matches);
			}
		} catch (_) {}
		/* Kun når vinduet faktisk er højere — ellers tegnes portræt-grid i et landskabsvindue. */
		if (inTabletBand && ih > iw + 16 && (portraitMq || mskDeviceOrientationIsPortrait() !== false)) return true;
		if (!window.matchMedia) return false;
		const mqLegacyA = window.matchMedia(
			'(min-width: 641px) and (max-width: 1024px) and (orientation: portrait)'
		);
		const mqLegacyB = window.matchMedia(
			'(min-width: 641px) and (max-width: 1024px) and (max-aspect-ratio: 1/1)'
		);
		const mqWideTouchA = window.matchMedia(
			'(min-width: 641px) and (max-width: 1366px) and (orientation: portrait) and ((hover: none) or (pointer: coarse))'
		);
		const mqWideTouchB = window.matchMedia(
			'(min-width: 641px) and (max-width: 1366px) and (max-aspect-ratio: 1/1) and ((hover: none) or (pointer: coarse))'
		);
		return !!(
			(mqLegacyA && mqLegacyA.matches) ||
			(mqLegacyB && mqLegacyB.matches) ||
			(mqWideTouchA && mqWideTouchA.matches) ||
			(mqWideTouchB && mqWideTouchB.matches)
		);
	} catch (_) {
		return false;
	}
}

/**
 * Portræt one-page (Om mig/Kontakt/Projekter): tablet + telefon.
 * Telefon arver samme peels/fuld-side som tablet; layout skalerer via viewport.
 */
function mskIsTabletPortraitSinglePage() {
	try {
		if (document.documentElement.classList.contains('msk-projects-ipad-portrait')) return true;
		if (document.documentElement.classList.contains('msk-projects-phone-portrait')) return true;
		if (document.documentElement.classList.contains('phone-portrait-zoom-stable')) return true;
		if (mskIsProjectsTabletPortraitViewport()) return true;
		if (typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport()) {
			return true;
		}
		/* Phone landscape: samme fulde one-page peel (ellers 50vw-notesbog → design “forsvinder”) */
		if (typeof mskIsProjectsShortLandscapeViewport === 'function' && mskIsProjectsShortLandscapeViewport()) {
			return true;
		}
		if (!window.matchMedia) return false;
		const phonePortrait = window.matchMedia(
			'(max-width: 640px) and (orientation: portrait)'
		);
		const phoneSquare = window.matchMedia(
			'(max-width: 640px) and (max-aspect-ratio: 1/1)'
		);
		if ((phonePortrait && phonePortrait.matches) || (phoneSquare && phoneSquare.matches)) {
			return true;
		}
		const phoneLs = window.matchMedia(
			'(max-width: 1024px) and (max-height: 520px) and (orientation: landscape)'
		);
		const phoneLsWide = window.matchMedia(
			'(max-width: 1024px) and (max-height: 520px) and (min-aspect-ratio: 1/1)'
		);
		if ((phoneLs && phoneLs.matches) || (phoneLsWide && phoneLsWide.matches)) {
			return true;
		}
		const portrait = window.matchMedia(
			'(min-width: 641px) and (max-width: 1366px) and (orientation: portrait)'
		);
		const squareish = window.matchMedia(
			'(min-width: 641px) and (max-width: 1366px) and (max-aspect-ratio: 1/1)'
		);
		return !!(portrait && portrait.matches) || !!(squareish && squareish.matches);
	} catch (_) {
		return false;
	}
}

/** Tomt linjeret papir (samme 25px-streger + rød margen som sketchbook). */
/** Rød margen: telefon 36px (matcher .left-margin), desktop/tablet 60px. */
function mskPaperRedMarginPx() {
	try {
		if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return 36;
		if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) return 36;
	} catch (_) {}
	return 60;
}
function mskApplyBlankLinedPaper(el) {
	if (!el) return;
	try {
		const mx = mskPaperRedMarginPx();
		el.style.setProperty(
			'background',
			[
				'linear-gradient(transparent 0px, transparent 24px, #d5d5d5 24px, #d5d5d5 25px, transparent 25px)',
				'linear-gradient(transparent 0px, transparent 26px, #e0e0e0 26px, #e0e0e0 27px, transparent 27px)',
				'linear-gradient(#ff6b6b, #ff6b6b)',
				'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.1) 0%, transparent 50%)',
				'#f5f5f0'
			].join(','),
			'important'
		);
		el.style.setProperty('background-size', '100% 25px, 100% 25px, 2px 100%, 100% 100%, 100% 100%', 'important');
		/* SKAL matche .left-margin — ellers hopper den røde streg midt i peelen (IMG_7941). */
		el.style.setProperty('background-position', '0 0, 0 0, ' + mx + 'px 0, 0 0, 0 0', 'important');
		el.style.setProperty('background-repeat', 'repeat, repeat, no-repeat, no-repeat, repeat', 'important');
		el.style.setProperty('background-color', '#f5f5f0', 'important');
	} catch (_) {}
}

/** Force sketchbook turn overlays to full viewport on tablet portrait (not 50vw book mid). */
function mskApplyAboutContactPortraitFullPage(root) {
	if (!root || !mskIsTabletPortraitSinglePage()) return;
	try {
		root.querySelectorAll(
			'.about-contact-turn, .contact-about-turn, .about-projects-turn, .projects-about-turn, .about-biocv-turn'
		).forEach((el) => {
			el.style.setProperty('left', '0px', 'important');
			el.style.setProperty('right', '0px', 'important');
			el.style.setProperty('top', '0px', 'important');
			el.style.setProperty('bottom', '0px', 'important');
			el.style.setProperty('width', '100%', 'important');
			el.style.setProperty('height', '100%', 'important');
		});
		root.querySelectorAll(
			'.about-contact-turn__under, .contact-about-turn__under, .about-contact-turn__flip, .contact-about-turn__flip, ' +
			'.about-projects-turn__under, .about-projects-turn__flip, ' +
			'.projects-about-under, .projects-about-turn__flip, ' +
			'.about-biocv-under, .about-biocv-turn__flip'
		).forEach((el) => {
			el.style.setProperty('left', '0px', 'important');
			el.style.setProperty('right', 'auto', 'important');
			el.style.setProperty('top', '0px', 'important');
			el.style.setProperty('width', '100vw', 'important');
			el.style.setProperty('min-width', '100vw', 'important');
			el.style.setProperty('max-width', 'none', 'important');
			el.style.setProperty('height', '100%', 'important');
			el.style.setProperty('min-height', '100%', 'important');
		});
		root.querySelectorAll(
			'.about-contact-turn__frame, .contact-about-turn__frame, ' +
			'.about-projects-turn__frame, .projects-about-frame, ' +
			'.about-biocv-frame'
		).forEach((fr) => {
			fr.style.setProperty('left', '0px', 'important');
			fr.style.setProperty('right', 'auto', 'important');
			fr.style.setProperty('width', '100vw', 'important');
			fr.style.setProperty('min-width', '100vw', 'important');
			fr.style.setProperty('transform', 'none', 'important');
		});
		/* Skjul non-reveal halves (match CSS one-page peel). Reveal stays visible:
		 * Projekter→Om mig / Om mig→Kontakt: under--right
		 * Kontakt→Om mig / Om mig→Projekter: under--left
		 */
		root.querySelectorAll(
			'.about-projects-turn__under--right, .contact-about-turn__under--right, ' +
			'.about-contact-turn__under--left, .projects-about-under--left'
		).forEach((el) => {
			el.style.setProperty('opacity', '0', 'important');
			el.style.setProperty('pointer-events', 'none', 'important');
		});
	} catch (_) {}
}

/** Låst iPad portræt mindmap — værdier i projects-ipad-portrait-lock.js */
function mskGetProjectsIpadPortraitLock() {
	try {
		return window.MSK_PROJECTS_IPAD_PORTRAIT_LOCK || null;
	} catch (_) {
		return null;
	}
}

/** Phone/tablet PT: iPad-lock rings object er klar (cold load eller deferred LS→PT). */
function mskProjectsPortraitLockRingsReady() {
	try {
		const L = mskGetProjectsIpadPortraitLock();
		return !!(L && L.rings);
	} catch (_) {
		return false;
	}
}

/**
 * Phone LS boot deferrer portrait-lock.js/css (p867). Ved PT: kick load + CSS.
 * Returnerer true når lock-rings er i hukommelsen.
 */
function mskEnsureProjectsPortraitLockAssetsLoaded() {
	try {
		if (mskProjectsPortraitLockRingsReady()) return true;
		try {
			if (typeof window.__mskLoadProjectsPortraitLockCss === 'function') {
				window.__mskLoadProjectsPortraitLockCss();
			}
		} catch (_) {}
		try {
			if (typeof window.__mskLoadProjectsIpadPortraitLockJs === 'function') {
				window.__mskLoadProjectsIpadPortraitLockJs();
			}
		} catch (_) {}
		return mskProjectsPortraitLockRingsReady();
	} catch (_) {
		return false;
	}
}

/**
 * p878: deferred lock ankom efter LS→PT paint — genopbyg ringe til cold-PT størrelser.
 * Hold mindmap skjult til ReadyToReveal (blank papir OK).
 */
function mskOnProjectsPortraitLockJsReady() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const root = document.documentElement;
		const phonePt =
			root.classList.contains('msk-projects-phone-portrait') ||
			!!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport());
		if (!phonePt) return;
		try {
			mskPhoneOrientLayoutFrozen = false;
		} catch (_) {}
		try {
			if (typeof mskInvalidatePhonePortraitProfileCache === 'function') {
				mskInvalidatePhonePortraitProfileCache();
			}
		} catch (_) {}
		try {
			if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
				mskApplyPhonePortraitProfileDocument();
			}
		} catch (_) {}
		try {
			root.classList.add('msk-projects-phone-orient-pending');
			root.classList.remove('msk-projects-phone-pt-ready', 'msk-projects-mindmap-painted');
			mskPhoneOrientPendingSince = Date.now();
		} catch (_) {}
		try {
			mskProjectsPhoneOrientHidePending();
		} catch (_) {}
		try {
			if (typeof mskProjectsScheduleOrientationRelayout === 'function') {
				mskProjectsScheduleOrientationRelayout();
			}
		} catch (_) {}
	} catch (_) {}
}
try {
	window.mskProjectsPortraitLockRingsReady = mskProjectsPortraitLockRingsReady;
	window.mskEnsureProjectsPortraitLockAssetsLoaded = mskEnsureProjectsPortraitLockAssetsLoaded;
	window.__mskOnProjectsPortraitLockJsReady = mskOnProjectsPortraitLockJsReady;
} catch (_) {}

function mskUseProjectsIpadPortraitLock() {
	try {
		if (!mskGetProjectsIpadPortraitLock()) return false;
		return !!(
			mskIsProjectsTabletPortraitViewport() ||
			document.documentElement.classList.contains('msk-projects-ipad-portrait')
		);
	} catch (_) {
		return false;
	}
}

function mskIpadPortraitLineLock(section) {
	const L = mskGetProjectsIpadPortraitLock();
	if (!L || !L.lines || !L.lines[section]) return null;
	if (mskUseProjectsIpadPortraitLock()) return L.lines[section];
	const phone = !!(
		mskIsProjectsPhonePortraitViewport() ||
		document.documentElement.classList.contains('msk-projects-phone-portrait')
	);
	if (phone && !mskIsProjectsTabletPortraitViewport()) return L.lines[section];
	return null;
}

/** Projekter: telefon landskab (kort viewport) — ellipse om hjernen, ikke portræt-grid. */
function mskIsProjectsPhoneLandscapeViewport() {
	try {
		if (mskIsProjectsTabletLandscapeViewport()) return false;
		/* Enhed portræt: aldrig phone LS (ellers forsvinder designet ved LS→PT). */
		try {
			if (
				document.body &&
				document.body.classList.contains('projects-page') &&
				mskDeviceOrientationIsPortrait() === true
			) {
				return false;
			}
		} catch (_) {}
		if (mskIsProjectsShortLandscapeViewport()) return true;
		/* iOS stuck dims: enhed landskab men inner* stadig højt → tving phone LS. */
		try {
			if (!document.body || !document.body.classList.contains('projects-page')) return false;
			const box = mskProjectsPhoneOrientEffectiveBox();
			if (!box.landscape) return false;
			const shortSide = Math.min(box.w, box.h);
			const longSide = Math.max(box.w, box.h);
			return shortSide <= MSK_PROJECTS_LANDSCAPE_MAX_H && longSide <= MSK_PROJECTS_LANDSCAPE_MAX_W;
		} catch (_) {
			return false;
		}
	} catch (_) {
		return false;
	}
}

/** Projekter: telefon portræt (≤640px) — samme 2+2 / hjernen / 2+2 grid som tablet portræt. */
function mskIsProjectsPhonePortraitViewport() {
	try {
		if (mskIsProjectsTabletLandscapeViewport()) return false;
		if (mskIsProjectsTabletPortraitViewport()) return false;
		/* Device portræt vinder over stuck LS-dims / short-landscape false positives. */
		try {
			if (
				document.body &&
				document.body.classList.contains('projects-page') &&
				mskDeviceOrientationIsPortrait() === true
			) {
				const box = mskProjectsPhoneOrientEffectiveBox();
				const shortSide = Math.min(box.w, box.h);
				if (shortSide <= 640) return true;
			}
		} catch (_) {}
		if (mskIsProjectsPhoneLandscapeViewport()) return false;
		let iw = Math.round(Math.max(1, window.innerWidth || 0));
		let ih = Math.round(Math.max(1, window.innerHeight || 0));
		try {
			if (document.body && document.body.classList.contains('projects-page')) {
				const box = mskProjectsPhoneOrientEffectiveBox();
				iw = box.w;
				ih = box.h;
				if (box.landscape && mskDeviceOrientationIsPortrait() !== true) return false;
			}
		} catch (_) {}
		if (iw > 640) return false;
		try {
			if (
				window.matchMedia &&
				(window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches ||
					window.matchMedia('(max-width: 640px) and (max-aspect-ratio: 1/1)').matches)
			) {
				return true;
			}
		} catch (_) {}
		return ih > iw + 8;
	} catch (_) {
		return false;
	}
}

/** Portræt-skitse-grid (telefon + tablet portræt). */
function mskIsProjectsPortraitSketchGridViewport() {
	try {
		return !!(mskIsProjectsTabletPortraitViewport() || mskIsProjectsPhonePortraitViewport());
	} catch (_) {
		return false;
	}
}

/** Aktivt portræt-skitse-grid (telefon + tablet) — samme design, samme ringe/streger. */
function mskIsProjectsPortraitGridRingsMode() {
	try {
		return !!(
			mskIsProjectsPortraitGridDocumentMode() ||
			(document.querySelector('.brainstorm-container') &&
				document.querySelector('.brainstorm-container').classList.contains('projects-mindmap--portrait'))
		);
	} catch (_) {
		return false;
	}
}

/** HTML-klasse + viewport: portræt-grid aktiv uanset timing i init/resize. */
function mskIsProjectsPortraitGridDocumentMode() {
	try {
		return !!(
			document.documentElement.classList.contains('msk-projects-phone-portrait') ||
			document.documentElement.classList.contains('msk-projects-ipad-portrait') ||
			mskIsProjectsPortraitSketchGridViewport()
		);
	} catch (_) {
		return false;
	}
}

/** Stabilt layout-mål til portræt-grid — KUN synlig viewport (inner*), aldrig clientHeight/papir. */
function mskProjectsPortraitLayoutViewportPx() {
	try {
		try {
			if (document.body && document.body.classList.contains('projects-page')) {
				const box = mskProjectsPhoneOrientEffectiveBox();
				if (box && box.w > 0 && box.h > 0) return { w: box.w, h: box.h };
			}
		} catch (_) {}
		const iw = Math.round(Math.max(1, window.innerWidth || 1));
		const ih = Math.round(Math.max(1, window.innerHeight || 1));
		return { w: iw, h: ih };
	} catch (_) {
		return { w: 375, h: 667 };
	}
}

/** iPad portraet = 1; telefon portraet = kontinuerlig skala fra iPhone 12 Pro (390px). */
function mskProjectsPortraitReferenceScale() {
	try {
		if (mskIsProjectsTabletPortraitViewport()) return 1;
		if (!mskIsProjectsPhonePortraitViewport()) return 1;
		const w = mskProjectsPortraitLayoutViewportPx().w || window.innerWidth || 375;
		try {
			if (typeof mskGetPhonePortraitProfileFactors === 'function') {
				return mskGetPhonePortraitProfileFactors(w).portraitScale;
			}
		} catch (_) {}
		const refW = 390;
		const refH = 844;
		const refBase = (refW / 1024) * 0.98;
		const layoutPx =
			typeof mskPhonePortraitLayoutPx === 'function'
				? mskPhonePortraitLayoutPx(w)
				: { w: w, h: window.innerHeight || refH };
		const wRatio = (layoutPx.w || w) / refW;
		const hRatio = (layoutPx.h || refH) / refH;
		const fitRatio = Math.max(0.48, Math.min(1.62, wRatio * 0.52 + hRatio * 0.48));
		return refBase * fitRatio;
	} catch (_) {
		return 0.38;
	}
}

/** Telefon portræt: skaler iPad-lock ringe/streger til smal viewport (læs kun lock — ændrer ikke iPad). */
function mskProjectsPhonePortraitIpadScale() {
	return mskProjectsPortraitReferenceScale();
}

function mskProjectsPortraitGridLayoutPx() {
	return mskProjectsPortraitLayoutViewportPx();
}

function mskProjectsPortraitReferenceCanvasPx() {
	return mskProjectsPortraitGridLayoutPx();
}

/**
 * Telefon portræt: synlig boks til scale (Safari-chrome / alle modeller).
 * Design-boks er ALTID iPhone 14 Pro Max 430×932 (samme som DevTools-design).
 */
function mskProjectsPhonePortraitUsableBox() {
	let w = Math.round(Math.max(1, window.innerWidth || 0));
	let h = Math.round(Math.max(1, window.innerHeight || 0));
	try {
		const vv = window.visualViewport;
		if (vv && vv.width > 40 && vv.height > 40) {
			const zoomed =
				(typeof vv.scale === 'number' && vv.scale > 1.015) ||
				!!(document.documentElement && document.documentElement.classList.contains('msk-browser-zoom-active'));
			if (!zoomed) {
				w = Math.round(Math.max(1, vv.width));
				h = Math.round(Math.max(1, vv.height));
			}
		}
	} catch (_) {}
	return { w: Math.max(1, w), h: Math.max(1, h) };
}

function mskProjectsPhonePortraitDesignBox() {
	return { w: MSK_PHONE_PT_REF_W, h: MSK_PHONE_PT_REF_H };
}

/** Telefon portræt: ALTID 14 Pro Max ref-canvas × scale — samme look som DevTools (p754). */
function mskApplyProjectsPortraitPhoneCanvasStyles() {
	try {
		const root = document.documentElement;
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		const phonePt =
			mskIsProjectsPhonePortraitViewport() ||
			!!(root && root.classList.contains('msk-projects-phone-portrait'));
		if (!phonePt) {
			try {
				root.classList.remove('msk-projects-phone-pt-ref-canvas');
			} catch (_) {}
			return;
		}
		if (!container.classList.contains('projects-mindmap--portrait')) return;

		const usable = mskProjectsPhonePortraitUsableBox();
		const design = mskProjectsPhonePortraitDesignBox();
		let fit = Math.min(usable.w / Math.max(1, design.w), usable.h / Math.max(1, design.h));
		if (!Number.isFinite(fit) || fit <= 0) fit = 1;
		/* Nip under Safari-chrome; på præcis 430×932 (DevTools) forbliver fit≈1. */
		fit = Math.max(0.7, Math.min(1, fit));
		if (fit < 0.995) fit = Math.max(0.7, fit * 0.985);

		root.style.setProperty('--phone-pt-design-w', `${design.w}px`);
		root.style.setProperty('--phone-pt-design-h', `${design.h}px`);
		root.style.setProperty('--projectsPortraitFit', String(Math.round(fit * 1000) / 1000));

		try {
			root.classList.add('msk-projects-phone-pt-ref-canvas');
		} catch (_) {}

		let cx = usable.w / 2;
		let cy = usable.h / 2;
		try {
			const vv = window.visualViewport;
			if (vv && vv.width > 40 && vv.height > 40) {
				cx = vv.offsetLeft + vv.width / 2;
				cy = vv.offsetTop + vv.height / 2;
			}
		} catch (_) {}
		const sFit = String(Math.round(fit * 1000) / 1000);
		try {
			container.style.removeProperty('inset');
		} catch (_) {}
		container.classList.add('projects-mindmap--phone-canvas');
		container.setAttribute('data-msk-portrait-canvas', '1');
		container.style.setProperty('display', 'block', 'important');
		/* p863: CSS orientation/ready gates own visibility — inline opacity:1 beats FOUC hide. */
		try {
			container.style.removeProperty('opacity');
			container.style.removeProperty('visibility');
			container.style.removeProperty('pointer-events');
		} catch (_) {}
		if (root.classList.contains('msk-projects-phone-orient-pending')) {
			container.style.setProperty('visibility', 'hidden', 'important');
			container.style.setProperty('opacity', '0', 'important');
			container.style.setProperty('pointer-events', 'none', 'important');
		}
		container.style.setProperty('overflow-x', 'clip', 'important');
		container.style.setProperty('overflow-y', 'visible', 'important');
		container.style.setProperty('z-index', '3', 'important');
		container.style.setProperty('position', 'fixed', 'important');
		container.style.setProperty('width', `${design.w}px`, 'important');
		container.style.setProperty('height', `${design.h}px`, 'important');
		container.style.setProperty('min-height', `${design.h}px`, 'important');
		container.style.setProperty('max-width', `${design.w}px`, 'important');
		container.style.setProperty('max-height', `${design.h}px`, 'important');
		container.style.setProperty('left', `${Math.round(cx)}px`, 'important');
		container.style.setProperty('top', `${Math.round(cy)}px`, 'important');
		container.style.setProperty('right', 'auto', 'important');
		container.style.setProperty('bottom', 'auto', 'important');
		container.style.setProperty('margin', '0', 'important');
		container.style.setProperty('transform', `translate(-50%, -50%) scale(${sFit})`, 'important');
		container.style.setProperty('transform-origin', 'center center', 'important');
		container.style.setProperty('--projectsPortraitFit', sFit);
		/* Papirlinjer skal scale med samme fit — ellers divergerer stregetæthed fra DevTools (p755). */
		try {
			mskSyncProjectsPhonePortraitPaperFit(cx, cy, sFit);
		} catch (_) {}
	} catch (_) {}
}

/** Phone-PT: papir-lag samme centrum/scale som mindmap-ref-canvas. */
function mskSyncProjectsPhonePortraitPaperFit(cx, cy, sFit) {
	try {
		const root = document.documentElement;
		if (!root.classList.contains('msk-projects-phone-pt-ref-canvas')) return;
		const layer = document.getElementById('msk-paper-lines-layer');
		if (!layer) return;
		const fit = parseFloat(sFit) || mskProjectsPhonePortraitFitNow() || 1;
		let x = cx;
		let y = cy;
		if (!(Number.isFinite(x) && Number.isFinite(y))) {
			const usable = mskProjectsPhonePortraitUsableBox();
			x = usable.w / 2;
			y = usable.h / 2;
			try {
				const vv = window.visualViewport;
				if (vv && vv.width > 40 && vv.height > 40) {
					x = vv.offsetLeft + vv.width / 2;
					y = vv.offsetTop + vv.height / 2;
				}
			} catch (_) {}
		}
		const nudge = root.style.getPropertyValue('--mskPaperLineNudge') || '0px';
		const cover =
			root.style.getPropertyValue('--mskPaperCover') ||
			`${Math.max(MSK_PHONE_PT_REF_W, MSK_PHONE_PT_REF_H, 1024)}px`;
		layer.style.setProperty('position', 'fixed', 'important');
		layer.style.setProperty('inset', 'auto', 'important');
		layer.style.setProperty('left', `${Math.round(x)}px`, 'important');
		layer.style.setProperty('top', `${Math.round(y)}px`, 'important');
		layer.style.setProperty('right', 'auto', 'important');
		layer.style.setProperty('bottom', 'auto', 'important');
		layer.style.setProperty('width', cover, 'important');
		layer.style.setProperty('height', cover, 'important');
		layer.style.setProperty('min-width', cover, 'important');
		layer.style.setProperty('min-height', cover, 'important');
		/* z=2 over ::before (z=1) — under mindmap (z=3). z=1 + transform tabte streger i WebKit. */
		layer.style.setProperty('z-index', '2', 'important');
		layer.style.setProperty(
			'transform',
			`translate(-50%, -50%) translateY(${nudge}) scale(${fit})`,
			'important'
		);
		layer.style.setProperty('-webkit-transform', `translate(-50%, -50%) translateY(${nudge}) scale(${fit})`, 'important');
		layer.style.setProperty('transform-origin', 'center center', 'important');
	} catch (_) {}
}

function mskClearProjectsPortraitPhoneCanvasStyles() {
	try {
		/* Portræt aktiv: genanvend fixed-canvas. Ellers: ryd inline (portræt→landskab). */
		if (
			mskIsProjectsPhonePortraitViewport() ||
			document.documentElement.classList.contains('msk-projects-phone-portrait')
		) {
			mskApplyProjectsPortraitPhoneCanvasStyles();
			return;
		}
		try {
			document.documentElement.classList.remove('msk-projects-phone-pt-ref-canvas');
			document.documentElement.style.removeProperty('--phone-pt-design-w');
			document.documentElement.style.removeProperty('--phone-pt-design-h');
			document.documentElement.style.removeProperty('--projectsPortraitFit');
		} catch (_) {}
		/* PT papir-fit (center+scale) må ikke hænge i LS — ellers forkert cover efter rotation. */
		try {
			const paper = document.getElementById('msk-paper-lines-layer');
			if (paper) {
				[
					'position',
					'inset',
					'left',
					'top',
					'right',
					'bottom',
					'width',
					'height',
					'min-width',
					'min-height',
					'z-index',
					'transform',
					'-webkit-transform',
					'transform-origin',
				].forEach((prop) => {
					try {
						paper.style.removeProperty(prop);
					} catch (_) {}
				});
			}
		} catch (_) {}
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		[
			'position',
			'inset',
			'width',
			'height',
			'display',
			'visibility',
			'opacity',
			'z-index',
			'transform',
			'left',
			'top',
			'right',
			'bottom',
			'max-width',
			'max-height',
			'min-height',
			'margin',
			'overflow',
			'overflow-x',
			'overflow-y',
		].forEach((prop) => {
			try {
				container.style.removeProperty(prop);
			} catch (_) {}
		});
		container.style.removeProperty('--projectsPortraitFit');
		container.classList.remove('projects-mindmap--phone-canvas');
		container.removeAttribute('data-msk-portrait-canvas');
	} catch (_) {}
}

/** Fjern telefon-portræt CSS-variabler der ellers “hænger” i landskab. */
function mskClearPhonePortraitProfileDocument() {
	try {
		const html = document.documentElement;
		if (!html) return;
		[
			'--phone-ref-w',
			'--phone-ref-h',
			'--phone-w-ratio',
			'--phone-h-ratio',
			'--phone-fit-ratio',
			'--phone-aspect-delta',
			'--phone-portrait-scale',
			'--pLabelMul',
			'--pNodeMul',
			'--pTitleInRing',
			'--pRepopFill',
			'--pRingMul',
			'--phone-row-span-adj',
			'--phone-scale-adj',
			'--phone-ring-adj',
			'--phone-ring-fit',
			'--phone-row-vert-mul',
			'--phone-safe-margin-adj',
			'--phone-line-adj',
			'--phone-col-inset-adj',
			'--phone-node-max-vw',
			'--phone-nudge-mul',
		].forEach((k) => {
			try {
				html.style.removeProperty(k);
			} catch (_) {}
		});
		try {
			delete html.dataset.phoneW;
			delete html.dataset.phoneH;
			delete html.dataset.phoneWRatio;
			delete html.dataset.phoneHRatio;
		} catch (_) {}
		try {
			if (typeof mskInvalidatePhonePortraitProfileCache === 'function') {
				mskInvalidatePhonePortraitProfileCache();
			}
		} catch (_) {}
	} catch (_) {}
}

/** Telefon portræt: Naturli'-titel med lidt mere kerning mellem N og A. */
function mskSyncNaturliPhonePortraitTitleAsset() {
	try {
		const img = document.querySelector(
			'.brainstorm-container .project-node__title-img--naturli'
		);
		if (!img) return;
		const phone = document.documentElement.classList.contains(
			'msk-projects-phone-portrait'
		);
		const phoneSrc = 'assets/Naturlig%20tekst-phone.webp';
		const deskSrc = 'assets/Naturlig%20tekst.webp';
		const cur = img.getAttribute('src') || '';
		const isPhoneAsset = /Naturlig(%20|[ ])tekst-phone/.test(cur);
		if (phone && !isPhoneAsset) img.setAttribute('src', phoneSrc);
		if (!phone && isPhoneAsset) img.setAttribute('src', deskSrc);
	} catch (_) {}
}

/** Tving telefon-portræt-klasser (DevTools resize, file://). */
function mskEnsureProjectsPhonePortraitCanvasMode() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return false;
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));
		if (iw > 640 || ih <= iw + 8) return false;
		if (mskIsProjectsTabletLandscapeViewport() || mskIsProjectsShortLandscapeViewport()) return false;
		document.documentElement.classList.add('msk-projects-phone-portrait', 'msk-projects-phone-portrait-no-scroll');
		const container = document.querySelector('.brainstorm-container');
		if (container) container.classList.add('projects-mindmap--portrait');
		mskSyncNaturliPhonePortraitTitleAsset();
		return true;
	} catch (_) {
		return false;
	}
}

/**
 * Enhedens orientering, før innerWidth/innerHeight når at følge med (iPad-rotation).
 * true = portræt, false = landskab, null = ukendt.
 */
function mskDeviceOrientationIsPortrait() {
	try {
		const so = window.screen && window.screen.orientation;
		if (so && so.type) {
			const t = String(so.type);
			if (t.indexOf('portrait') === 0) return true;
			if (t.indexOf('landscape') === 0) return false;
		}
	} catch (_) {}
	try {
		if (typeof window.orientation === 'number' && !isNaN(window.orientation)) {
			const a = Math.abs(window.orientation) % 180;
			if (a === 0) return true;
			if (a === 90) return false;
		}
	} catch (_) {}
	try {
		if (window.matchMedia) {
			if (window.matchMedia('(orientation: landscape)').matches) return false;
			if (window.matchMedia('(orientation: portrait)').matches) return true;
		}
	} catch (_) {}
	return null;
}

/**
 * Telefon Projekter: effektiv W/H når iOS har frosne inner* (video-bug).
 * Bytter akser hvis enheden siger landskab men vinduet stadig er højt (og omvendt).
 */
function mskProjectsPhoneOrientEffectiveBox() {
	try {
		let iw = Math.round(Math.max(1, window.innerWidth || 0));
		let ih = Math.round(Math.max(1, window.innerHeight || 0));
		try {
			const vv = window.visualViewport;
			if (vv && vv.width > 40 && vv.height > 40) {
				iw = Math.round(Math.max(1, Math.min(iw, Math.round(vv.width))));
				ih = Math.round(Math.max(1, Math.min(ih, Math.round(vv.height))));
			}
		} catch (_) {}
		const deviceP = mskDeviceOrientationIsPortrait();
		const wantLandscape = deviceP === false;
		const wantPortrait = deviceP === true;
		if (wantLandscape && ih > iw + 16) {
			const longSide = Math.max(iw, ih);
			const shortSide = Math.min(iw, ih);
			return { w: longSide, h: shortSide, stuck: true, landscape: true, portrait: false };
		}
		if (wantPortrait && iw > ih + 16) {
			const longSide = Math.max(iw, ih);
			const shortSide = Math.min(iw, ih);
			return { w: shortSide, h: longSide, stuck: true, landscape: false, portrait: true };
		}
		const landscape = iw > ih + 16;
		return {
			w: iw,
			h: ih,
			stuck: false,
			landscape,
			portrait: !landscape && ih > iw + 8,
		};
	} catch (_) {
		return {
			w: Math.round(Math.max(1, window.innerWidth || 1)),
			h: Math.round(Math.max(1, window.innerHeight || 1)),
			stuck: false,
			landscape: false,
			portrait: true,
		};
	}
}
try {
	window.mskProjectsPhoneOrientEffectiveBox = mskProjectsPhoneOrientEffectiveBox;
} catch (_) {}

/**
 * DevTools iPad landskab: orientation: landscape matcher, men innerWidth/innerHeight kan stadig være byttet (1024×1366).
 * Returner layout-bredde/højde med korteste kant som højde når vi er i tablet-landskab-tilstand.
 */
function mskProjectsTabletLandscapeLayoutPx() {
	try {
		let iw = Math.round(Math.max(1, window.innerWidth || 0));
		let ih = Math.round(Math.max(1, window.innerHeight || 0));
		const vv = window.visualViewport;
		if (vv && vv.width >= 200 && vv.height >= 200) {
			iw = Math.round(Math.max(1, Math.min(iw, vv.width)));
			ih = Math.round(Math.max(1, Math.min(ih, vv.height)));
		}
		const landscapeMq =
			!!(
				window.matchMedia &&
				(window.matchMedia('(orientation: landscape)').matches ||
					window.matchMedia('(min-aspect-ratio: 1/1)').matches)
			);
		const inTabletBand =
			Math.max(iw, ih) >= 1024 &&
			Math.max(iw, ih) <= MSK_PROJECTS_TABLET_LONG_MAX_PX &&
			Math.min(iw, ih) >= 600;
		/* Kun byt mål når enheden faktisk er landscape — ikke når iPad er drejet til portræt. */
		if (landscapeMq && inTabletBand && ih > iw && mskDeviceOrientationIsPortrait() !== true) {
			return { w: ih, h: iw, swapped: true };
		}
		if (iw > ih + 16 && iw >= 1024 && iw <= MSK_PROJECTS_TABLET_LONG_MAX_PX) return { w: iw, h: ih, swapped: false };
		return { w: iw, h: ih, swapped: false };
	} catch (_) {
		return {
			w: Math.round(Math.max(1, window.innerWidth || 1)),
			h: Math.round(Math.max(1, window.innerHeight || 1)),
			swapped: false,
		};
	}
}

/**
 * Projekter: iPad / tablet landskab (1024–1366 bred) — desktop-ellipse, ikke lodret portræt-grid.
 */
function mskIsProjectsTabletLandscapeViewport() {
	try {
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));
		const longSide = Math.max(iw, ih);
		const shortSide = Math.min(iw, ih);
		const inTabletBand = longSide >= 1024 && longSide <= MSK_PROJECTS_TABLET_LONG_MAX_PX && shortSide >= 600;
		/* Landskab bliver, indtil vinduet faktisk er højere. Ellers blandes de to designs. */
		if (mskDeviceOrientationIsPortrait() === true && ih > iw + 16) return false;
		if (inTabletBand && ih > iw + 16) {
			/* Højt vindue er portræt, medmindre enheden eksplicit er landscape (DevTools med byttede mål). */
			if (mskDeviceOrientationIsPortrait() !== false) return false;
			let portraitMq = false;
			try {
				portraitMq = !!(
					window.matchMedia &&
					(window.matchMedia('(orientation: portrait)').matches ||
						window.matchMedia('(max-aspect-ratio: 1/1)').matches)
				);
			} catch (_) {}
			if (portraitMq) return false;
		}
		const dim = mskProjectsTabletLandscapeLayoutPx();
		if (dim.w >= 1024 && dim.w <= MSK_PROJECTS_TABLET_LONG_MAX_PX && dim.h >= 600 && dim.w > dim.h + 16) return true;
		if (!window.matchMedia) return false;
		const mqA = window.matchMedia(
			'(min-width: 1024px) and (max-width: 1400px) and (orientation: landscape)'
		);
		const mqB = window.matchMedia(
			'(min-width: 1024px) and (max-width: 1400px) and (min-aspect-ratio: 1/1)'
		);
		return !!((mqA && mqA.matches) || (mqB && mqB.matches));
	} catch (_) {
		return false;
	}
}

/** Projekter touch: tablet landskab = ellipse; tablet/telefon portræt = 2+2-grid; telefon landskab = ellipse. */
function mskApplyProjectsIpadLandscapeDocumentMode() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return false;
		const root = document.documentElement;
		const wasPhonePt = root.classList.contains('msk-projects-phone-portrait');
		const wasPhoneLs = root.classList.contains('msk-projects-phone-landscape');
		const tabletPortrait = mskIsProjectsTabletPortraitViewport();
		const phonePortrait = mskIsProjectsPhonePortraitViewport();
		const phoneLandscape = mskIsProjectsPhoneLandscapeViewport();
		let tabletLandscape = !tabletPortrait && !phonePortrait && mskIsProjectsTabletLandscapeViewport();
		/* DevTools: orientation landscape men inner* byttet — kun når vi ikke er i portræt-grid */
		if (!tabletLandscape && !tabletPortrait && !phonePortrait && !phoneLandscape) {
			try {
				const dim = mskProjectsTabletLandscapeLayoutPx();
				if (dim.w >= 1024 && dim.w <= MSK_PROJECTS_TABLET_LONG_MAX_PX && dim.h >= 600 && dim.w > dim.h + 16) tabletLandscape = true;
			} catch (_) {}
		}
		const portraitGrid = tabletPortrait || phonePortrait;
		const on = tabletLandscape;
		/* Resize kan flippe mode før orientationchange — skjul STRAKS (aldrig REPOP+NATURLI-flash). */
		const phoneOrientFlip =
			(phoneLandscape && wasPhonePt) ||
			(phonePortrait && wasPhoneLs) ||
			(phoneLandscape && !wasPhoneLs && wasPhonePt) ||
			(phonePortrait && !wasPhonePt && wasPhoneLs);
		if (phoneOrientFlip) {
			try {
				mskPhoneOrientFlipAtMs = Date.now();
			} catch (_) {}
			try {
				root.classList.remove('msk-projects-phone-ls-ready', 'msk-projects-phone-pt-ready');
			} catch (_) {}
			try {
				mskProjectsPhoneOrientHidePending();
			} catch (_) {}
		}

		root.classList.toggle('msk-projects-ipad-landscape', tabletLandscape);
		root.classList.toggle('msk-projects-ipad-landscape-no-scroll', tabletLandscape);
		root.classList.toggle('msk-projects-ipad-portrait', tabletPortrait);
		root.classList.toggle('msk-projects-ipad-portrait-no-scroll', tabletPortrait);
		root.classList.toggle('msk-projects-phone-portrait', phonePortrait);
		root.classList.toggle('msk-projects-phone-landscape', phoneLandscape);
		root.classList.toggle('msk-projects-phone-portrait-no-scroll', phonePortrait);
		/* p884: desktop/tablet må ikke beholde phone pending efter mode-toggle. */
		if (!phonePortrait && !phoneLandscape) {
			try {
				mskProjectsPhoneOrientClearNonPhoneLeak();
			} catch (_) {}
		}
		if (phoneOrientFlip) {
			try {
				mskProjectsPhoneOrientHidePending();
			} catch (_) {}
			try {
				/* Kick settle hvis orientationchange ikke er kommet endnu. */
				if (typeof mskProjectsScheduleOrientationRelayout === 'function') {
					mskProjectsScheduleOrientationRelayout();
				}
			} catch (_) {}
		}
		if (phoneLandscape) {
			try {
				mskSyncProjectsPhoneLandscapeFit();
			} catch (_) {}
			if (phoneOrientFlip || root.classList.contains('msk-projects-phone-orient-pending')) {
				try {
					mskProjectsPhoneOrientHidePending();
				} catch (_) {}
			}
		} else {
			try {
				mskClearProjectsPhoneLandscapeRefCanvas();
			} catch (_) {}
		}
		if (phonePortrait) {
			try {
				mskEnsureProjectsPortraitLockAssetsLoaded();
			} catch (_) {}
			try {
				if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
					mskApplyPhonePortraitProfileDocument();
				}
			} catch (_) {}
		} else {
			/* Portræt→landskab: profil-vars må ikke blive hængende (papir/skala ser ud som portræt). */
			try {
				mskClearPhonePortraitProfileDocument();
			} catch (_) {}
			try {
				document.documentElement.classList.remove('phone-portrait-zoom-stable');
			} catch (_) {}
		}
		try {
			mskSyncNaturliPhonePortraitTitleAsset();
		} catch (_) {}
		const container = document.querySelector('.brainstorm-container');
		if (container) {
			if (tabletLandscape || phoneLandscape) {
				container.classList.remove('projects-mindmap--portrait', 'projects-mindmap--phone-canvas');
				/* Tablet LS: fjern inline badges. Phone LS: behold Kravling+Brainfarts i cirklerne. */
				if (tabletLandscape && !phoneLandscape) {
					container
						.querySelectorAll(
							'.kravling-nomineret-badge--inline, .dandd-badge--inline, .kobajer-kravling-2024-badge--inline, .brainfarts-build__sign--inline, .brainfarts-construction-line--inline'
						)
						.forEach((el) => {
							try {
								el.remove();
							} catch (_) {}
						});
				} else if (phoneLandscape) {
					container
						.querySelectorAll('.kobajer-kravling-2024-badge--inline')
						.forEach((el) => {
							try {
								el.remove();
							} catch (_) {}
						});
					try {
						mskEnsureBrainfartsPhoneLandscapeInlineSign();
					} catch (_) {}
					try {
						mskEnsureKravlingPhoneLandscapeInlineBadge();
					} catch (_) {}
					try {
						mskEnsureDandDPhoneLandscapeInlineBadge();
					} catch (_) {}
					try {
						mskEnsureKobajerPhoneLandscapeInlineBadge();
					} catch (_) {}
				}
				/*
				 * Telefon landskab: ryd KUN hvis portræt-grid stadig hænger.
				 * Ellers (hvert resize-tick) slettes ellipse left/top → tekster stables til venstre.
				 */
				if (phoneLandscape && mskProjectsMindmapHasPortraitGridArtifacts()) {
					try {
						mskProjectsMindmapClearPortraitGridArtifacts();
					} catch (_) {}
					try {
						mskClearProjectsPortraitPhoneCanvasStyles();
					} catch (_) {}
				}
				/* Cold load / efter clear: mangler left → sync ellipse (guard mod re-entry fra positionNodes). */
				if (phoneLandscape && !window.__mskPhoneLsEllipseLayoutRunning) {
					try {
						const orphans = container.querySelectorAll('a.project-node');
						let needs = false;
						orphans.forEach((n) => {
							if (!n.style.left) needs = true;
						});
						if (needs) {
							window.__mskPhoneLsEllipseLayoutRunning = true;
							window.__mskProjectsBypassSpokeFreeze = true;
							window.__mskProjectsForceLayout = true;
							window.__mskProjectsRelayoutNow = true;
							try {
								mskProjectsMindmapLastLayoutIw = -1;
								mskProjectsMindmapLastLayoutIh = -1;
							} catch (_) {}
							try {
								if (typeof window.__mskProjectsRelayout === 'function') {
									window.__mskProjectsRelayout(true);
								}
							} finally {
								window.__mskPhoneLsEllipseLayoutRunning = false;
							}
						}
					} catch (_) {
						window.__mskPhoneLsEllipseLayoutRunning = false;
					}
				}
			} else if (portraitGrid) {
				container.classList.add('projects-mindmap--portrait');
				container.classList.remove('projects-mindmap--phone-canvas');
			}
			container.classList.toggle('projects-mindmap--ipad-landscape', tabletLandscape);
		}
		if (on) {
			mskApplyUngeModUvIpadLandscapeTitleNudge();
			mskApplyDurexIpadLandscapeTitleNudge();
			mskApplyTwisterIpadLandscapeTitleNudge();
			mskApplyBrainfartsIpadLandscapeConstructionSign();
			mskSyncBrainfartsIpadConstructionSignOpacity();
		} else {
			mskClearUngeModUvIpadLandscapeTitleNudge();
			mskClearDurexIpadLandscapeTitleNudge();
			mskClearTwisterIpadLandscapeTitleNudge();
			if (portraitGrid) mskApplyProjectsPortraitPhoneCanvasStyles();
			else mskClearProjectsPortraitPhoneCanvasStyles();
		}
		return on;
	} catch (_) {
		return false;
	}
}

/** Portræt-grid efterladt DOM/inline (typisk portræt→landskab uden refresh). */
function mskProjectsMindmapHasPortraitGridArtifacts() {
	try {
		const container = document.querySelector('.brainstorm-container');
		if (!container) return false;
		if (container.querySelector('.msk-portrait-ring-overlay')) return true;
		if (container.classList.contains('projects-mindmap--portrait')) return true;
		if (document.querySelector('.project-node[data-msk-grid-cx]')) return true;
		return false;
	} catch (_) {
		return false;
	}
}

/** Fjern portræt-grid så ellipse-landskab kan tegnes rent (tablet portræt→landskab). */
function mskProjectsMindmapClearPortraitGridArtifacts() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const container = document.querySelector('.brainstorm-container');
		const svg = document.querySelector('.connecting-lines');
		const brain = document.querySelector('.brain');
		const nodes = document.querySelectorAll('.project-node');
		/* Under rotation: behold hide — ellers flash’er flow-layout (kun REPOP/NATURLI sideværts). */
		const orientPending = document.documentElement.classList.contains(
			'msk-projects-phone-orient-pending'
		);

		if (container) {
			container.querySelectorAll('.msk-portrait-ring-overlay').forEach((el) => {
				try {
					el.remove();
				} catch (_) {}
			});
			[
				'position',
				'inset',
				'width',
				'height',
				'display',
				'visibility',
				'opacity',
				'z-index',
				'transform',
				'left',
				'top',
				'right',
				'bottom',
				'max-width',
				'max-height',
				'overflow',
			].forEach((prop) => {
				if (orientPending && (prop === 'opacity' || prop === 'visibility' || prop === 'pointer-events')) {
					return;
				}
				try {
					container.style.removeProperty(prop);
				} catch (_) {}
			});
			container.classList.remove('projects-mindmap--portrait', 'projects-mindmap--phone-canvas');
			container.removeAttribute('data-msk-portrait-canvas');
			if (orientPending) {
				container.style.setProperty('opacity', '0', 'important');
				container.style.setProperty('visibility', 'hidden', 'important');
				container.style.setProperty('pointer-events', 'none', 'important');
			}
		}
		if (svg) {
			try {
				delete svg.dataset.mskDynamicGraphicsBuilt;
			} catch (_) {}
			svg.querySelectorAll('.dynamic-mindmap-line, .mobile-mindmap-line').forEach((el) => {
				try {
					el.remove();
				} catch (_) {}
			});
		}
		if (brain) {
			try {
				brain.removeAttribute('style');
			} catch (_) {}
		}
		nodes.forEach((node) => {
			try {
				/* Fjerner HTML left/top også — ellipse SKAL genplacere synkront efter clear. */
				node.removeAttribute('style');
				delete node.dataset.mskGridCx;
				delete node.dataset.mskGridCy;
				const title = node.querySelector('.project-node__title');
				if (title) title.removeAttribute('style');
				node.querySelectorAll('.node-label').forEach((el) => el.removeAttribute('style'));
				node
					.querySelectorAll(
						'.dandd-badge--inline, .kravling-nomineret-badge--inline, .kobajer-kravling-2024-badge--inline'
					)
					.forEach((el) => el.remove());
				const bfSign = node.querySelector('.brainfarts-build__sign--inline');
				if (bfSign) bfSign.remove();
			} catch (_) {}
		});
		if (container) {
			[
				'.repop-kravling-line',
				'.twister-dandd-line',
				'.kobajer-arrow',
				'.dandd-badge',
				'.kravling-nomineret-badge',
				'.kobajer-kravling-2024-badge',
			].forEach((sel) => {
				container.querySelectorAll(sel).forEach((el) => {
					try {
						el.removeAttribute('style');
					} catch (_) {}
				});
			});
		}
		/* Clear uden sync layout = noder i document-flow (kun REPOP/NATURLI synlige). */
		try {
			window.__mskProjectsBypassSpokeFreeze = true;
			window.__mskProjectsForceLayout = true;
			window.__mskProjectsRelayoutNow = true;
			mskProjectsMindmapLastLayoutIw = -1;
			mskProjectsMindmapLastLayoutIh = -1;
		} catch (_) {}
	} catch (_) {}
}

/**
 * iOS Safari: body position:fixed + 100dvh (phone-portrait-no-scroll) fryser ofte
 * innerWidth/innerHeight ved rotation → portræt-layout bliver hængende i landskab
 * (kun REPOP/NATURLI), og LS-canvas 430px bliver hængende i portræt (squashed top).
 * Lås op FØR vi måler/tegner.
 */
function mskProjectsPhoneOrientUnlockViewport() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const root = document.documentElement;
		const body = document.body;
		const deviceP = mskDeviceOrientationIsPortrait();
		const iw = window.innerWidth || 0;
		const ih = window.innerHeight || 0;
		const wantLandscape = deviceP === false || iw > ih + 16;
		/* Fjern fixed/no-scroll der fryser iOS-viewport — behold LS-canvas hvis vi er på vej til/i landskab. */
		root.classList.remove(
			'msk-projects-phone-portrait-no-scroll',
			'msk-projects-ipad-portrait-no-scroll',
			'msk-projects-ipad-landscape-no-scroll'
		);
		[
			'position',
			'width',
			'height',
			'max-height',
			'min-height',
			'inset',
			'top',
			'left',
			'right',
			'bottom',
			'overflow',
			'overflow-x',
			'overflow-y',
		].forEach((p) => {
			try {
				body.style.removeProperty(p);
			} catch (_) {}
			try {
				root.style.removeProperty(p);
			} catch (_) {}
		});
		if (!wantLandscape) {
			try {
				mskPhoneLsFitFreeze = null;
			} catch (_) {}
			try {
				mskClearProjectsPhoneLandscapeRefCanvas();
			} catch (_) {}
			const c = document.querySelector('.brainstorm-container');
			if (c) {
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
				].forEach((p) => {
					try {
						c.style.removeProperty(p);
					} catch (_) {}
				});
			}
		}
		try {
			void body.offsetHeight;
		} catch (_) {}
	} catch (_) {}
}
try {
	window.mskProjectsPhoneOrientUnlockViewport = mskProjectsPhoneOrientUnlockViewport;
} catch (_) {}

/** Telefon: er mindmap/papir “ødelagt” efter rotation? */
function mskProjectsPhoneOrientIsBroken() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return false;
		const deviceP = mskDeviceOrientationIsPortrait();
		const box = mskProjectsPhoneOrientEffectiveBox();
		const iw = box.w || window.innerWidth || 0;
		const ih = box.h || window.innerHeight || 0;
		const wide = iw > ih + 16 || box.landscape;
		const tall = ih > iw + 16 || box.portrait;
		const rawIw = Math.round(window.innerWidth || 0);
		const rawIh = Math.round(window.innerHeight || 0);
		const rawWide = rawIw > rawIh + 16;
		const rawTall = rawIh > rawIw + 16;
		const root = document.documentElement;
		/* Enhed landskab men HTML stadig portræt (video: sideværts kun REPOP/NATURLI). */
		if (deviceP === false && root.classList.contains('msk-projects-phone-portrait')) return true;
		if (deviceP === true && root.classList.contains('msk-projects-phone-landscape')) return true;
		if (wide && root.classList.contains('msk-projects-phone-portrait')) return true;
		if (tall && root.classList.contains('msk-projects-phone-landscape')) return true;
		/* p861: rå viewport vinder over swapped EffectiveBox (squashed LS-bånd i PT). */
		if (rawTall && root.classList.contains('msk-projects-phone-landscape')) return true;
		if (rawWide && root.classList.contains('msk-projects-phone-portrait')) return true;
		if (rawTall && root.classList.contains('msk-projects-phone-ls-ref-canvas')) return true;
		if (rawTall && root.classList.contains('msk-projects-phone-ls-ready')) return true;

		const phoneLs =
			!!(typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport()) ||
			root.classList.contains('msk-projects-phone-landscape') ||
			(deviceP === false && (wide || box.stuck));
		const phonePt =
			!!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport()) ||
			root.classList.contains('msk-projects-phone-portrait') ||
			(deviceP === true && (tall || box.stuck));
		if (!phoneLs && !phonePt) return false;
		const nodes = document.querySelectorAll('.brainstorm-container a.project-node');
		if (!nodes.length) return true;
		let missingLeft = 0;
		let minT = Infinity;
		let maxB = -Infinity;
		let minL = Infinity;
		let maxR = -Infinity;
		let visible = 0;
		nodes.forEach((n) => {
			if (!n.style.left) missingLeft += 1;
			const r = n.getBoundingClientRect();
			if (r.width < 2 && r.height < 2) return;
			visible += 1;
			minT = Math.min(minT, r.top);
			maxB = Math.max(maxB, r.bottom);
			minL = Math.min(minL, r.left);
			maxR = Math.max(maxR, r.right);
		});
		/* Ringe/ovaler (ikke kun tekst-noder) — det er dem der typisk klippes i phone LS. */
		try {
			document
				.querySelectorAll(
					'.brainstorm-container .connecting-lines image.hand-drawn-frame, .brainstorm-container .msk-portrait-ring-overlay'
				)
				.forEach((el) => {
					const r = el.getBoundingClientRect();
					if (r.width < 2 && r.height < 2) return;
					minT = Math.min(minT, r.top);
					maxB = Math.max(maxB, r.bottom);
					minL = Math.min(minL, r.left);
					maxR = Math.max(maxR, r.right);
				});
		} catch (_) {}
		if (phoneLs && missingLeft > 0) return true;
		const svg = document.querySelector('.connecting-lines');
		const dyn = svg
			? svg.querySelectorAll('image.dynamic-mindmap-line, .dynamic-mindmap-line, .msk-portrait-ring-overlay')
					.length
			: 0;
		if (dyn < 4) return true;
		const spanH = maxB - minT;
		const spanW = maxR - minL;
		/* LS→portræt: mindmap klemt i ~430px-bånd øverst mens papir er fuldt højt. */
		if (phonePt && visible >= 4 && spanH > 0 && spanH < ih * 0.42) return true;
		/* Portræt→LS: kun top-noder synlige / for smal span. */
		if (phoneLs && visible >= 2 && spanW > 0 && spanW < iw * 0.42) return true;
		if (phonePt) {
			const c = document.querySelector('.brainstorm-container');
			if (c) {
				const ch = c.getBoundingClientRect().height;
				if (ch > 40 && ch < ih * 0.55) return true;
				const tr = c.style.transform || '';
				if (tr.indexOf('scale(') !== -1) return true;
				const hs = parseFloat(c.style.height || c.style.maxHeight || '');
				if (Number.isFinite(hs) && hs > 0 && hs < ih * 0.55) return true;
			}
			/* p878: LS→PT uden portrait-lock → fallback-ringe (~⅓) indtil refresh. */
			try {
				if (!mskProjectsPortraitLockRingsReady()) return true;
				const overlays = document.querySelectorAll(
					'.brainstorm-container .msk-portrait-ring-overlay.hand-drawn-frame'
				);
				if (overlays.length >= 6) {
					let maxW = 0;
					overlays.forEach((el) => {
						const w = parseFloat(el.style.width) || el.getBoundingClientRect().width || 0;
						if (w > maxW) maxW = w;
					});
					/* Cold PT 430-wide: største ring ~430px; fallback-race ~140–190. */
					if (maxW > 0 && maxW < 240) return true;
				}
			} catch (_) {}
			/* Telefon portræt: papirlinjer kun på #msk-paper-lines-layer (ikke ::before). */
			try {
				const paper = document.getElementById('msk-paper-lines-layer');
				let layerOk = false;
				if (paper) {
					const pcs = window.getComputedStyle(paper);
					const half = paper.querySelector('.msk-paper-lines-layer__half');
					const hbg = half ? window.getComputedStyle(half).backgroundImage || '' : '';
					layerOk =
						pcs.display !== 'none' &&
						pcs.visibility !== 'hidden' &&
						parseFloat(pcs.opacity || '1') > 0.05 &&
						!!(hbg && hbg !== 'none' && hbg.indexOf('repeating-linear-gradient') !== -1);
				}
				if (!layerOk) return true;
			} catch (_) {}
		}
		if (phoneLs) {
			const c = document.querySelector('.brainstorm-container');
			if (c && c.classList.contains('projects-mindmap--portrait')) return true;
			/* PT→LS / for stor fit: noder/ringe klippet af viewport. */
			if (visible >= 6 && (minT < -4 || maxB > ih + 4 || minL < -10 || maxR > iw + 10)) return true;
			/* Telefon LS: papirlinjer skal også være der (samme lag som portræt). */
			try {
				const paper = document.getElementById('msk-paper-lines-layer');
				let layerOk = false;
				if (paper) {
					const pcs = window.getComputedStyle(paper);
					const half = paper.querySelector('.msk-paper-lines-layer__half');
					const hbg = half ? window.getComputedStyle(half).backgroundImage || '' : '';
					const rect = paper.getBoundingClientRect();
					layerOk =
						pcs.display !== 'none' &&
						pcs.visibility !== 'hidden' &&
						parseFloat(pcs.opacity || '1') > 0.05 &&
						rect.width > iw * 0.5 &&
						rect.height > ih * 0.5 &&
						!!(hbg && hbg !== 'none' && hbg.indexOf('repeating-linear-gradient') !== -1);
				}
				if (!layerOk) return true;
			} catch (_) {}
		}
		return false;
	} catch (_) {
		return false;
	}
}

/** Telefon rotation: reparation hvis clear/race efterlod flow-layout eller papir uden linjer. */
function mskProjectsPhoneOrientHealthRepair() {
	try {
		if (window.__mskPhoneOrientHealthRepairing) return;
		if (mskPhoneOrientLayoutFrozen) return;
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		if (!mskProjectsPhoneOrientIsBroken()) return;
		window.__mskPhoneOrientHealthRepairing = true;
		try {
			mskProjectsPhoneOrientUnlockViewport();
		} catch (_) {}
		const deviceP = mskDeviceOrientationIsPortrait();
		const iw = window.innerWidth || 0;
		const ih = window.innerHeight || 0;
		let phoneLs =
			!!(typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport());
		let phonePt =
			!phoneLs &&
			!!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport());
		/* Device vinder over stuck inner* — ellers LS→PT aldrig forlader landskab. */
		if (deviceP === true) {
			phoneLs = false;
			phonePt = true;
		} else if (deviceP === false) {
			phoneLs = true;
			phonePt = false;
		} else if (!phoneLs && !phonePt) {
			if (iw > ih + 16) phoneLs = true;
			else if (ih > iw + 16) phonePt = true;
		}
		if (!phoneLs && !phonePt) return;
		mskEnsureProjectsPaperLinesAfterOrient();
		if (phoneLs) {
			try {
				mskPhoneLsFitFreeze = null;
			} catch (_) {}
			document.documentElement.classList.remove(
				'msk-projects-phone-portrait',
				'msk-projects-phone-portrait-no-scroll',
				'phone-portrait-zoom-stable'
			);
			document.documentElement.classList.add('msk-projects-phone-landscape');
			/* painted først når ReadyToReveal — ellers flash’er sideværts portræt. */
			if (!document.documentElement.classList.contains('msk-projects-phone-orient-pending')) {
				document.documentElement.classList.add('msk-projects-mindmap-painted');
			}
			try {
				if (mskProjectsMindmapHasPortraitGridArtifacts()) {
					mskProjectsMindmapClearPortraitGridArtifacts();
				}
			} catch (_) {}
			try {
				mskClearPhonePortraitProfileDocument();
			} catch (_) {}
			try {
				mskClearProjectsPortraitPhoneCanvasStyles();
			} catch (_) {}
			try {
				mskSyncProjectsPhoneLandscapeFit();
			} catch (_) {}
			const c = document.querySelector('.brainstorm-container');
			if (c) c.classList.remove('projects-mindmap--portrait', 'projects-mindmap--phone-canvas');
		} else if (phonePt) {
			try {
				mskClearProjectsPhoneLandscapeRefCanvas();
			} catch (_) {}
			document.documentElement.classList.remove(
				'msk-projects-phone-landscape',
				'msk-projects-phone-ls-ref-canvas'
			);
			document.documentElement.classList.add(
				'msk-projects-phone-portrait',
				'msk-projects-phone-portrait-no-scroll',
				'phone-portrait-zoom-stable'
			);
			if (!document.documentElement.classList.contains('msk-projects-phone-orient-pending')) {
				document.documentElement.classList.add('msk-projects-mindmap-painted');
			}
			try {
				if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
					mskApplyPhonePortraitProfileDocument();
				}
			} catch (_) {}
			try {
				mskApplyProjectsPortraitPhoneCanvasStyles();
			} catch (_) {}
			const c = document.querySelector('.brainstorm-container');
			if (c) {
				c.classList.add('projects-mindmap--portrait');
				c.classList.remove('projects-mindmap--phone-canvas');
			}
			try {
				const paper = document.getElementById('msk-paper-lines-layer');
				if (paper) {
					paper.style.setProperty('display', 'flex', 'important');
					paper.style.setProperty('visibility', 'visible', 'important');
					paper.style.setProperty('opacity', '1', 'important');
				}
			} catch (_) {}
		}
		window.__mskProjectsBypassSpokeFreeze = true;
		window.__mskProjectsForceLayout = true;
		window.__mskProjectsRelayoutNow = true;
		try {
			mskProjectsMindmapLastLayoutIw = -1;
			mskProjectsMindmapLastLayoutIh = -1;
		} catch (_) {}
		if (typeof window.__mskProjectsRelayout === 'function') {
			window.__mskProjectsRelayout(true);
		}
		document.documentElement.dispatchEvent(new CustomEvent('msk-relayout-projects-mindmap'));
		mskEnsureProjectsPaperLinesAfterOrient();
		/* Clear/relayout kan have fjernet hide — genopret pending-skjul med det samme. */
		try {
			if (document.documentElement.classList.contains('msk-projects-phone-orient-pending')) {
				mskProjectsPhoneOrientHidePending();
			}
		} catch (_) {}
	} catch (_) {}
	finally {
		try {
			window.__mskPhoneOrientHealthRepairing = false;
		} catch (_) {}
	}
}
try {
	window.mskProjectsPhoneOrientHealthRepair = mskProjectsPhoneOrientHealthRepair;
} catch (_) {}

/**
 * Telefon: skjul mindmap under rotation.
 * Regel: kun godkendt phone-LS ELLER phone-portræt må nogensinde vises —
 * aldrig sideværts portræt / squashed LS-bånd / midlertidig ellipse.
 * Papirlinjer forbliver synlige.
 */
function mskProjectsPhoneStripInlineReveal(el) {
	try {
		if (!el || !el.style) return;
		el.style.setProperty('opacity', '0', 'important');
		el.style.setProperty('visibility', 'hidden', 'important');
		el.style.setProperty('pointer-events', 'none', 'important');
	} catch (_) {}
}

/**
 * p862: rå viewport-aspect klar til reveal.
 * ALDRIG reveal på stuck-EffectiveBox alene — det malede LS i stadig-høj viewport
 * (REPOP+NATURLI-bånd) og squashed LS-bånd i PT.
 * Acceptér inner* ELLER visualViewport ELLER screen.* aspect (Safari lag-hierarki).
 * Layout må gerne køre mens skjult; reveal først når mindst ét rå signal matcher.
 */
function mskProjectsPhoneOrientRawAspectReady(wantPortrait, wantLandscape) {
	try {
		const iw = Math.round(window.innerWidth || 0);
		const ih = Math.round(window.innerHeight || 0);
		let vw = iw;
		let vh = ih;
		try {
			const vv = window.visualViewport;
			if (vv && vv.width > 40 && vv.height > 40) {
				vw = Math.round(vv.width);
				vh = Math.round(vv.height);
			}
		} catch (_) {}
		let sw = 0;
		let sh = 0;
		try {
			sw = Math.round((window.screen && (window.screen.width || window.screen.availWidth)) || 0);
			sh = Math.round((window.screen && (window.screen.height || window.screen.availHeight)) || 0);
		} catch (_) {}
		const rawWide = iw > ih + 16 || vw > vh + 16 || (sw > 40 && sh > 40 && sw > sh + 16);
		const rawTall = ih > iw + 16 || vh > vw + 16 || (sw > 40 && sh > 40 && sh > sw + 16);
		if (wantLandscape) return !!rawWide;
		if (wantPortrait) return !!rawTall;
		return false;
	} catch (_) {
		return false;
	}
}
try {
	window.mskProjectsPhoneOrientRawAspectReady = mskProjectsPhoneOrientRawAspectReady;
} catch (_) {}

/** Synk aspect-klasse fra dims (Safari: iw>ih før orientation-media). */
function mskProjectsPhoneSyncAspectClass() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const root = document.documentElement;
		const iw = Math.round(window.innerWidth || 0);
		const ih = Math.round(window.innerHeight || 0);
		const shortSide = Math.min(iw, ih);
		if (shortSide > 640 || !mskProjectsPhoneOrientIsPhoneScope()) {
			root.classList.remove('msk-projects-phone-aspect-ls', 'msk-projects-phone-aspect-pt');
			try {
				mskProjectsPhoneOrientClearNonPhoneLeak();
			} catch (_) {}
			return;
		}
		const deviceP = mskDeviceOrientationIsPortrait();
		/* Device vinder over midlertidigt byttede dims under rotation. */
		if (deviceP === false || (deviceP !== true && iw > ih + 8)) {
			root.classList.add('msk-projects-phone-aspect-ls');
			root.classList.remove('msk-projects-phone-aspect-pt');
			if (!root.classList.contains('msk-projects-phone-ls-ready')) {
				mskProjectsPhoneOrientHidePending();
			}
		} else if (deviceP === true || ih > iw + 8) {
			root.classList.add('msk-projects-phone-aspect-pt');
			root.classList.remove('msk-projects-phone-aspect-ls', 'msk-projects-phone-ls-ready');
			/* Mid-flip: drop pt-ready so CSS portrait gate stays blank until RevealIfReady. */
			if (root.classList.contains('msk-projects-phone-orient-pending')) {
				root.classList.remove('msk-projects-phone-pt-ready');
			}
		}
	} catch (_) {}
}

/** p860/p861: pending-start + watchdog — aldrig permanent blank / broken efter flip. */
let mskPhoneOrientPendingSince = 0;
let mskPhoneOrientWatchdogTimer = 0;
let mskPhoneOrientHealthTimer = 0;
let mskPhoneOrientHealthBrokenTries = 0;
function mskProjectsPhoneOrientArmHealthPoll() {
	try {
		if (mskPhoneOrientHealthTimer) return;
		mskPhoneOrientHealthTimer = window.setInterval(() => {
			try {
				if (!document.body || !document.body.classList.contains('projects-page')) return;
				const root = document.documentElement;
				/* p884: kun ægte phone-scope — pending-klasse alene er desktop-leak. */
				if (!mskProjectsPhoneOrientIsPhoneScope()) {
					mskProjectsPhoneOrientClearNonPhoneLeak();
					return;
				}
				if (root.classList.contains('msk-projects-phone-orient-pending')) {
					mskProjectsPhoneOrientArmWatchdog();
					return;
				}
				/*
				 * p870: efter pt/ls-ready — kun hard mode-mismatch må hide igen.
				 * (painted kan midlertidigt mangle mens Relayout kører; papir-flap ≠ blink.)
				 */
				if (
					!root.classList.contains('msk-projects-phone-orient-pending') &&
					(root.classList.contains('msk-projects-phone-pt-ready') ||
						root.classList.contains('msk-projects-phone-ls-ready'))
				) {
					let hardMismatch = false;
					try {
						const deviceP = mskDeviceOrientationIsPortrait();
						hardMismatch =
							(deviceP === false && root.classList.contains('msk-projects-phone-portrait')) ||
							(deviceP === true && root.classList.contains('msk-projects-phone-landscape'));
					} catch (_) {}
					if (!hardMismatch) {
						mskPhoneOrientHealthBrokenTries = 0;
						return;
					}
				}
				let broken = false;
				try {
					broken =
						typeof mskProjectsPhoneOrientIsBroken === 'function' && mskProjectsPhoneOrientIsBroken();
				} catch (_) {}
				if (!broken) {
					mskPhoneOrientHealthBrokenTries = 0;
					return;
				}
				/* p866: cap broken-retry thrash — never infinite hide/relayout loops. */
				if (mskPhoneOrientHealthBrokenTries >= 12) return;
				mskPhoneOrientHealthBrokenTries += 1;
				/* Visible broken design (REPOP-bånd / squashed LS) — skjul + settle igen. */
				mskPhoneOrientLayoutFrozen = false;
				mskProjectsPhoneOrientHidePending();
				if (typeof mskProjectsScheduleOrientationRelayout === 'function') {
					mskProjectsScheduleOrientationRelayout();
				}
			} catch (_) {}
		}, 400);
	} catch (_) {}
}
try {
	window.mskProjectsPhoneOrientArmHealthPoll = mskProjectsPhoneOrientArmHealthPoll;
} catch (_) {}
function mskProjectsPhoneOrientEnsureChromeVisible() {
	try {
		document
			.querySelectorAll(
				'body.projects-page .navbar, body.projects-page .nav-toggle, body.projects-page .nav-toggle *, body.projects-page .msk-build-stamp'
			)
			.forEach((el) => {
				if (!el || !el.style) return;
				el.style.removeProperty('opacity');
				el.style.removeProperty('visibility');
				el.style.removeProperty('pointer-events');
				el.style.setProperty('opacity', '1', 'important');
				el.style.setProperty('visibility', 'visible', 'important');
				el.style.setProperty('pointer-events', 'auto', 'important');
			});
	} catch (_) {}
}
/** Resolve want PT/LS: device først, ellers rå aspect (undgå null → stuck blank forever). */
function mskProjectsPhoneOrientWantFlags() {
	try {
		const deviceP = mskDeviceOrientationIsPortrait();
		if (deviceP === true) return { wantPortrait: true, wantLandscape: false };
		if (deviceP === false) return { wantPortrait: false, wantLandscape: true };
		const iw = Math.round(window.innerWidth || 0);
		const ih = Math.round(window.innerHeight || 0);
		if (iw > ih + 16) return { wantPortrait: false, wantLandscape: true };
		if (ih > iw + 16) return { wantPortrait: true, wantLandscape: false };
		try {
			if (typeof window.mskProjectsPhoneOrientRawAspectHint === 'function') {
				const a = window.mskProjectsPhoneOrientRawAspectHint();
				if (a && a.wide && !a.tall) return { wantPortrait: false, wantLandscape: true };
				if (a && a.tall && !a.wide) return { wantPortrait: true, wantLandscape: false };
			}
		} catch (_) {}
		return { wantPortrait: false, wantLandscape: false };
	} catch (_) {
		return { wantPortrait: false, wantLandscape: false };
	}
}
try {
	window.mskProjectsPhoneOrientWantFlags = mskProjectsPhoneOrientWantFlags;
} catch (_) {}

/** Strukturel soft-ready: godkendt LS/PT-klasser + noder — uden LinesMatchNodes (failsafe). */
function mskProjectsPhoneOrientSoftApprovedReady() {
	try {
		const root = document.documentElement;
		if (!root.classList.contains('msk-projects-phone-orient-pending')) return true;
		const box = mskProjectsPhoneOrientEffectiveBox();
		const iw = Math.max(1, box.w || window.innerWidth || 1);
		const ih = Math.max(1, box.h || window.innerHeight || 1);
		const flags = mskProjectsPhoneOrientWantFlags();
		const wantPortrait = flags.wantPortrait;
		const wantLandscape = flags.wantLandscape;
		if (!wantPortrait && !wantLandscape) return false;
		/* p862: rå aspect skal matche — ellers sideværts PT / squashed LS. */
		if (!mskProjectsPhoneOrientRawAspectReady(wantPortrait, wantLandscape)) return false;
		if (wantPortrait && root.classList.contains('msk-projects-phone-landscape')) return false;
		if (wantLandscape && root.classList.contains('msk-projects-phone-portrait')) return false;
		const c = document.querySelector('.brainstorm-container');
		if (!c) return false;
		const nodes = document.querySelectorAll('.brainstorm-container a.project-node');
		if (nodes.length < 6) return false;
		let positioned = 0;
		nodes.forEach((n) => {
			if (n.style.left) positioned += 1;
		});
		if (positioned < 6) return false;
		const svg = document.querySelector('.connecting-lines');
		const dyn = svg
			? svg.querySelectorAll(
					'image.dynamic-mindmap-line, .dynamic-mindmap-line, .msk-portrait-ring-overlay, image.hand-drawn-frame'
				).length
			: 0;
		if (dyn < 4) return false;
		if (wantPortrait) {
			if (!root.classList.contains('msk-projects-phone-portrait')) return false;
			if (root.classList.contains('msk-projects-phone-ls-ref-canvas')) return false;
			if (!c.classList.contains('projects-mindmap--portrait')) return false;
			const ch = c.getBoundingClientRect().height;
			const rawIh = Math.round(window.innerHeight || 0);
			const tallRef = Math.max(ih, rawIh);
			if (ch > 40 && ch < Math.min(tallRef * 0.38, 480)) return false;
			/* p870: kræv ring-overlays — ellers soft-reveal uden final cirkler → hop. */
			try {
				const rings = c.querySelectorAll('.msk-portrait-ring-overlay.hand-drawn-frame');
				if (rings.length < 6) return false;
			} catch (_) {
				return false;
			}
			/* p878: vent på iPad-lock (deferred fra phone LS) — ellers for små fallback-ringe. */
			try {
				mskEnsureProjectsPortraitLockAssetsLoaded();
				if (!mskProjectsPortraitLockRingsReady()) return false;
				let maxW = 0;
				c.querySelectorAll('.msk-portrait-ring-overlay.hand-drawn-frame').forEach((el) => {
					const w = parseFloat(el.style.width) || 0;
					if (w > maxW) maxW = w;
				});
				if (maxW > 0 && maxW < 240) return false;
			} catch (_) {
				return false;
			}
			return true;
		}
		if (wantLandscape) {
			if (!root.classList.contains('msk-projects-phone-landscape')) return false;
			if (c.classList.contains('projects-mindmap--portrait')) return false;
			try {
				if (mskProjectsMindmapHasPortraitGridArtifacts()) return false;
			} catch (_) {}
			if (!root.classList.contains('msk-projects-phone-ls-ref-canvas')) {
				try {
					if (typeof mskSyncProjectsPhoneLandscapeFit === 'function') mskSyncProjectsPhoneLandscapeFit();
				} catch (_) {}
				if (!root.classList.contains('msk-projects-phone-ls-ref-canvas')) return false;
			}
			let inView = 0;
			let hasTw = false;
			let hasKob = false;
			let hasBf = false;
			nodes.forEach((n) => {
				const r = n.getBoundingClientRect();
				let cx;
				let cy;
				if (r.width >= 4 && r.height >= 4) {
					cx = r.left + r.width / 2;
					cy = r.top + r.height / 2;
				} else {
					const l = parseFloat(n.style.left || '');
					const t = parseFloat(n.style.top || '');
					if (!(Number.isFinite(l) && Number.isFinite(t))) return;
					cx = l;
					cy = t;
				}
				if (cx >= -40 && cx <= iw + 40 && cy >= -40 && cy <= ih + 40) {
					inView += 1;
					const href = (n.getAttribute('href') || '').toLowerCase();
					if (href.indexOf('twister') !== -1) hasTw = true;
					if (href.indexOf('kobajer') !== -1) hasKob = true;
					if (href.indexOf('brainfarts') !== -1) hasBf = true;
				}
			});
			if (inView < 6 || !hasTw || !hasKob || !hasBf) return false;
			return true;
		}
		return false;
	} catch (_) {
		return false;
	}
}
function mskProjectsPhoneOrientArmWatchdog() {
	try {
		if (mskPhoneOrientWatchdogTimer) return;
		mskPhoneOrientWatchdogTimer = window.setInterval(() => {
			try {
				const root = document.documentElement;
				/* p861: også reparér broken afsløret state (ikke kun pending). */
				if (!root.classList.contains('msk-projects-phone-orient-pending')) {
					/*
					 * p870: efter pt/ls-ready — kun hard mode-mismatch (ellers papir-flap blink).
					 */
					if (
						root.classList.contains('msk-projects-phone-pt-ready') ||
						root.classList.contains('msk-projects-phone-ls-ready')
					) {
						let hardMismatch = false;
						try {
							const deviceP = mskDeviceOrientationIsPortrait();
							hardMismatch =
								(deviceP === false && root.classList.contains('msk-projects-phone-portrait')) ||
								(deviceP === true && root.classList.contains('msk-projects-phone-landscape'));
						} catch (_) {}
						if (!hardMismatch) {
							window.clearInterval(mskPhoneOrientWatchdogTimer);
							mskPhoneOrientWatchdogTimer = 0;
							mskPhoneOrientPendingSince = 0;
							return;
						}
					}
					let broken = false;
					try {
						broken =
							typeof mskProjectsPhoneOrientIsBroken === 'function' && mskProjectsPhoneOrientIsBroken();
					} catch (_) {}
					if (broken) {
						try {
							mskPhoneOrientLayoutFrozen = false;
							mskProjectsPhoneOrientHidePending();
							if (typeof mskProjectsScheduleOrientationRelayout === 'function') {
								mskProjectsScheduleOrientationRelayout();
							}
						} catch (_) {}
						return;
					}
					window.clearInterval(mskPhoneOrientWatchdogTimer);
					mskPhoneOrientWatchdogTimer = 0;
					mskPhoneOrientPendingSince = 0;
					return;
				}
				const age = Date.now() - (mskPhoneOrientPendingSince || Date.now());
				mskProjectsPhoneOrientEnsureChromeVisible();
				/* Hurtig poll: reveal så snart godkendt layout er klar. */
				if (typeof mskProjectsPhoneOrientRevealIfReady === 'function') {
					if (mskProjectsPhoneOrientRevealIfReady(age > 500)) {
						window.clearInterval(mskPhoneOrientWatchdogTimer);
						mskPhoneOrientWatchdogTimer = 0;
						return;
					}
				}
				/* p861: keep kicking settle mens pending — ikke stop ved 1.6s (iOS dims kan lande sent). */
				if (age > 180 && typeof mskProjectsScheduleOrientationRelayout === 'function') {
					const gap = age < 2000 ? 420 : age < 6000 ? 900 : 1400;
					if (!window.__mskPhoneOrientWatchdogKicked || Date.now() - window.__mskPhoneOrientWatchdogKicked > gap) {
						window.__mskPhoneOrientWatchdogKicked = Date.now();
						mskPhoneOrientLayoutFrozen = false;
						mskProjectsScheduleOrientationRelayout();
					}
				}
				/* Failsafe soft: godkendt struktur uden LinesMatchNodes — aldrig broken intermediate. */
				if (age > 700 && mskProjectsPhoneOrientSoftApprovedReady()) {
					if (mskProjectsPhoneOrientRevealIfReady(true) || mskProjectsPhoneOrientForceRevealSoftApproved()) {
						window.clearInterval(mskPhoneOrientWatchdogTimer);
						mskPhoneOrientWatchdogTimer = 0;
					}
				}
			} catch (_) {}
		}, 90);
	} catch (_) {}
}
/** Sidste udvej: afslør kun når SoftApprovedReady — aldrig force af broken state. */
function mskProjectsPhoneOrientForceRevealSoftApproved() {
	try {
		if (!mskProjectsPhoneOrientSoftApprovedReady()) return false;
		/* SoftApproved inkluderer allerede RawAspectReady — dobbelt-check. */
		const flags = mskProjectsPhoneOrientWantFlags();
		if (!mskProjectsPhoneOrientRawAspectReady(flags.wantPortrait, flags.wantLandscape)) return false;
		const prevFlip = mskPhoneOrientFlipAtMs;
		mskPhoneOrientFlipAtMs = 0;
		const ok = mskProjectsPhoneOrientRevealIfReady(true);
		if (!ok && mskProjectsPhoneOrientSoftApprovedReady()) {
			/* SoftApproved men ReadyToReveal stadig strict — clear flip-gate + soft portrait path. */
			const root = document.documentElement;
			try {
				mskEnsureProjectsPaperLinesAfterOrient();
			} catch (_) {}
			const clearInlineHide = (el) => {
				try {
					if (!el || !el.style) return;
					el.style.removeProperty('opacity');
					el.style.removeProperty('visibility');
					el.style.removeProperty('pointer-events');
					el.style.removeProperty('content-visibility');
				} catch (_) {}
			};
			const c = document.querySelector('.brainstorm-container');
			if (c) {
				clearInlineHide(c);
				try {
					c.querySelectorAll('*').forEach(clearInlineHide);
				} catch (_) {}
			}
			mskProjectsPhoneOrientEnsureChromeVisible();
			root.classList.remove('msk-projects-phone-orient-pending', 'msk-mindmap-booting');
			root.classList.add('msk-projects-mindmap-painted');
			try {
				if (mskDeviceOrientationIsPortrait() === false || root.classList.contains('msk-projects-phone-landscape')) {
					root.classList.add('msk-projects-phone-ls-ready');
					root.classList.remove('msk-projects-phone-pt-ready');
				} else {
					root.classList.remove('msk-projects-phone-ls-ready');
					root.classList.add('msk-projects-phone-pt-ready');
				}
			} catch (_) {
				if (root.classList.contains('msk-projects-phone-landscape')) {
					root.classList.add('msk-projects-phone-ls-ready');
					root.classList.remove('msk-projects-phone-pt-ready');
				} else {
					root.classList.add('msk-projects-phone-pt-ready');
				}
			}
			root.dataset.mskMindmapRevealed = '1';
			mskProjectsOrientSettleGen += 1;
			mskPhoneOrientLayoutFrozen = true;
			mskPhoneOrientPendingSince = 0;
			return true;
		}
		mskPhoneOrientFlipAtMs = prevFlip;
		return !!ok;
	} catch (_) {
		return false;
	}
}
try {
	window.mskProjectsPhoneOrientSoftApprovedReady = mskProjectsPhoneOrientSoftApprovedReady;
	window.mskProjectsPhoneOrientArmWatchdog = mskProjectsPhoneOrientArmWatchdog;
} catch (_) {}

/**
 * p884: ægte telefon-viewport (dims) — ALDRIG desktop/tablet.
 * Må ikke bruge orient-pending / phone-* klasser alene (cirkulær leak → blank desktop).
 */
function mskProjectsPhoneOrientIsPhoneScope() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return false;
		try {
			if (
				window.matchMedia &&
				window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches
			) {
				return false;
			}
		} catch (_) {}
		try {
			if (typeof mskIsProjectsTabletLandscapeViewport === 'function' && mskIsProjectsTabletLandscapeViewport()) {
				return false;
			}
			if (typeof mskIsProjectsTabletPortraitViewport === 'function' && mskIsProjectsTabletPortraitViewport()) {
				return false;
			}
		} catch (_) {}
		try {
			if (typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport()) {
				return true;
			}
			if (typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport()) {
				return true;
			}
		} catch (_) {}
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));
		const shortSide = Math.min(iw, ih);
		const longSide = Math.max(iw, ih);
		if (shortSide <= 640 && longSide <= 1024) return true;
		if (shortSide <= MSK_PROJECTS_LANDSCAPE_MAX_H && longSide <= MSK_PROJECTS_LANDSCAPE_MAX_W && iw > ih + 8) {
			return true;
		}
		return false;
	} catch (_) {
		return false;
	}
}

/** p884: fjern phone hide/pending der er lækket ind på desktop/tablet. */
function mskProjectsPhoneOrientClearNonPhoneLeak() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return false;
		if (mskProjectsPhoneOrientIsPhoneScope()) return false;
		const root = document.documentElement;
		const leaked =
			root.classList.contains('msk-projects-phone-orient-pending') ||
			root.classList.contains('msk-projects-phone-landscape') ||
			root.classList.contains('msk-projects-phone-portrait') ||
			root.classList.contains('msk-projects-phone-ls-ready') ||
			root.classList.contains('msk-projects-phone-pt-ready') ||
			root.classList.contains('msk-projects-phone-aspect-ls') ||
			root.classList.contains('msk-projects-phone-aspect-pt') ||
			root.classList.contains('msk-projects-phone-ls-ref-canvas') ||
			root.classList.contains('phone-portrait-zoom-stable') ||
			root.classList.contains('msk-projects-phone-portrait-no-scroll');
		/* Kun phone-leak — rør ikke legitim desktop msk-mindmap-booting alene. */
		if (!leaked) return false;
		root.classList.remove(
			'msk-projects-phone-orient-pending',
			'msk-projects-phone-landscape',
			'msk-projects-phone-portrait',
			'msk-projects-phone-portrait-no-scroll',
			'phone-portrait-zoom-stable',
			'msk-projects-phone-ls-ready',
			'msk-projects-phone-pt-ready',
			'msk-projects-phone-ls-ref-canvas',
			'msk-projects-phone-aspect-ls',
			'msk-projects-phone-aspect-pt',
			'msk-mindmap-booting'
		);
		root.classList.add('msk-projects-mindmap-painted');
		root.dataset.mskMindmapRevealed = '1';
		mskPhoneOrientPendingSince = 0;
		mskPhoneOrientLayoutFrozen = false;
		const c = document.querySelector('.brainstorm-container');
		if (c) {
			try {
				c.style.removeProperty('opacity');
				c.style.removeProperty('visibility');
				c.style.removeProperty('pointer-events');
			} catch (_) {}
			try {
				c.querySelectorAll('.brain, .project-node, a.project-node, .connecting-lines').forEach((el) => {
					if (!el || !el.style) return;
					el.style.removeProperty('opacity');
					el.style.removeProperty('visibility');
					el.style.removeProperty('pointer-events');
				});
			} catch (_) {}
			try {
				c.dataset.mskRevealed = '1';
			} catch (_) {}
		}
		try {
			mskProjectsPhoneOrientEnsureChromeVisible();
		} catch (_) {}
		return true;
	} catch (_) {
		return false;
	}
}
try {
	window.mskProjectsPhoneOrientIsPhoneScope = mskProjectsPhoneOrientIsPhoneScope;
	window.mskProjectsPhoneOrientClearNonPhoneLeak = mskProjectsPhoneOrientClearNonPhoneLeak;
} catch (_) {}

function mskProjectsPhoneOrientHidePending() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const root = document.documentElement;
		/* p884: kun ægte phone-scope — pending/klasser alene må IKKE skjule desktop. */
		if (!mskProjectsPhoneOrientIsPhoneScope()) {
			mskProjectsPhoneOrientClearNonPhoneLeak();
			return;
		}
		const wasPending = root.classList.contains('msk-projects-phone-orient-pending');
		root.classList.add('msk-projects-phone-orient-pending');
		root.classList.remove(
			'msk-projects-mindmap-painted',
			'msk-projects-phone-ls-ready',
			'msk-projects-phone-pt-ready'
		);
		root.classList.add('msk-mindmap-booting');
		if (!wasPending || !mskPhoneOrientPendingSince) {
			mskPhoneOrientPendingSince = Date.now();
		}
		mskProjectsPhoneOrientArmWatchdog();
		mskProjectsPhoneOrientArmHealthPoll();
		try {
			document.body.classList.remove('nav-open');
		} catch (_) {}
		const c = document.querySelector('.brainstorm-container');
		if (c) {
			/* Inline opacity:1 from portrait boot beats stylesheet — always override. */
			mskProjectsPhoneStripInlineReveal(c);
			try {
				c.querySelectorAll('.brain, .project-node, a.project-node, .connecting-lines').forEach((el) => {
					mskProjectsPhoneStripInlineReveal(el);
				});
			} catch (_) {}
		}
		/* MENU/chrome skal forblive synlig under pending — kun mindmap skjules. */
		mskProjectsPhoneOrientEnsureChromeVisible();
	} catch (_) {}
}

/**
 * Streger skal ramme noder (ellers freeze efter forkert paint = “streger i luften”).
 * Matcher line-bbox midtpunkt mod hjerne↔node midtpunkt.
 * Kræver særligt Twister + Købajer (de 2 under hjernen) — ellers kan 4 øvre streger
 * “bestå” mens under-hjernen stadig er korte stubs efter LS→PT.
 */
function mskProjectsPhoneOrientLinesMatchNodes() {
	try {
		const brain = document.querySelector('.brainstorm-container .brain');
		const nodes = document.querySelectorAll('.brainstorm-container a.project-node');
		const lines = document.querySelectorAll(
			'.brainstorm-container .connecting-lines image.dynamic-mindmap-line, .brainstorm-container .connecting-lines .dynamic-mindmap-line'
		);
		if (!brain || nodes.length < 6 || lines.length < 4) return false;
		const br = brain.getBoundingClientRect();
		if (br.width < 4 || br.height < 4) return false;
		const bcx = br.left + br.width / 2;
		const bcy = br.top + br.height / 2;
		const lineRects = [];
		lines.forEach((line) => {
			const lr = line.getBoundingClientRect();
			if (lr.width < 2 && lr.height < 2) return;
			/* Asset-streger: width = længde, height = tykkelse — bbox.span lyver efter rotate. */
			const attrLen = parseFloat(line.getAttribute('width') || '0') || 0;
			lineRects.push({
				lr,
				span: Math.max(lr.width, lr.height),
				attrLen,
				cx: lr.left + lr.width / 2,
				cy: lr.top + lr.height / 2,
			});
		});
		if (lineRects.length < 4) return false;
		let matched = 0;
		let twOk = false;
		let kobOk = false;
		const nodeBy = (part) => {
			for (let i = 0; i < nodes.length; i++) {
				const h = (nodes[i].getAttribute('href') || '').toLowerCase();
				if (h.indexOf(part) !== -1) return nodes[i];
			}
			return null;
		};
		const chainOk = (fromPart, toPart) => {
			const a = nodeBy(fromPart);
			const b = nodeBy(toPart);
			if (!a || !b) return false;
			const ar = a.getBoundingClientRect();
			const br = b.getBoundingClientRect();
			if (ar.width < 4 || br.width < 4) return false;
			const ax = ar.left + ar.width / 2;
			const ay = ar.top + ar.height / 2;
			const bx = br.left + br.width / 2;
			const by = br.top + br.height / 2;
			const mx = (ax + bx) / 2;
			const my = (ay + by) / 2;
			const gap = Math.hypot(bx - ax, by - ay) || 1;
			const tol = Math.max(40, Math.min(100, gap * 0.5));
			return lineRects.some((item) => {
				if (Math.hypot(item.cx - mx, item.cy - my) > tol) return false;
				return item.attrLen >= Math.max(56, gap * 0.28);
			});
		};
		nodes.forEach((n) => {
			const r = n.getBoundingClientRect();
			if (r.width < 4 || r.height < 4) return;
			const href = (n.getAttribute('href') || '').toLowerCase();
			const nx = r.left + r.width / 2;
			const ny = r.top + r.height / 2;
			const mx = (bcx + nx) / 2;
			const my = (bcy + ny) / 2;
			const spokeLen = Math.hypot(nx - bcx, ny - bcy) || 1;
			const tol = Math.max(48, Math.min(110, spokeLen * 0.45));
			const underBrain = href.indexOf('twister') !== -1 || href.indexOf('kobajer') !== -1;
			const hit = lineRects.some((item) => {
				const nearMid = Math.hypot(item.cx - mx, item.cy - my) <= tol;
				if (!nearMid) return false;
				/* Under-hjernen: længde måles fra ansigt-kant (ikke kornkrans) — ca. spoke − 0.45*face. */
				if (underBrain) {
					let face = Math.min(br.width, br.height);
					try {
						const cssBrain = getComputedStyle(document.documentElement)
							.getPropertyValue('--projectsBrainSize')
							.trim();
						const facePx = parseFloat(cssBrain) || 0;
						if (facePx > 40 && facePx < face) face = facePx;
					} catch (_) {}
					const edgeSpoke = Math.max(48, spokeLen - face * 0.45);
					return item.attrLen >= edgeSpoke * 0.55;
				}
				return true;
			});
			if (hit) {
				matched += 1;
				if (href.indexOf('twister') !== -1) twOk = true;
				if (href.indexOf('kobajer') !== -1) kobOk = true;
			}
		});
		const brfOk = chainOk('twister', 'brainfarts');
		const byeOk = chainOk('kobajer', 'byens');
		return matched >= 4 && twOk && kobOk && brfOk && byeOk;
	} catch (_) {
		return false;
	}
}

/** Efter endelig phone-portræt node-layout: tving streg-rebuild (ellers peger LS-streger forbi). */
function mskProjectsPhoneOrientForceSpokeRebuild() {
	try {
		const svg = document.querySelector('.brainstorm-container .connecting-lines');
		if (svg) {
			try {
				delete svg.dataset.mskDynamicGraphicsBuilt;
			} catch (_) {}
		}
		window.__mskProjectsBypassSpokeFreeze = true;
		window.__mskProjectsForceLayout = true;
		window.__mskProjectsRelayoutNow = true;
		mskProjectsMindmapLastLayoutIw = -1;
		mskProjectsMindmapLastLayoutIh = -1;
		if (typeof window.__mskProjectsRelayout === 'function') {
			window.__mskProjectsRelayout(true);
		}
		document.documentElement.dispatchEvent(new CustomEvent('msk-relayout-projects-mindmap'));
	} catch (_) {}
}

/** Telefon: kun true når layout matcher godkendt LS eller godkendt portræt. */
function mskProjectsPhoneOrientReadyToReveal() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return true;
		const root = document.documentElement;
		if (!root.classList.contains('msk-projects-phone-orient-pending')) return true;
		const box = mskProjectsPhoneOrientEffectiveBox();
		const iw = Math.max(1, box.w || window.innerWidth || 1);
		const ih = Math.max(1, box.h || window.innerHeight || 1);
		const flags = mskProjectsPhoneOrientWantFlags();
		const wantPortrait = flags.wantPortrait;
		const wantLandscape = flags.wantLandscape;
		if (!wantPortrait && !wantLandscape) return false;
		/* p862: rå aspect skal matche før reveal (undgå sideværts PT / squashed LS). */
		if (!mskProjectsPhoneOrientRawAspectReady(wantPortrait, wantLandscape)) return false;
		/* Mode-mismatch = ikke klar (fuld isBroken blokerer ellers forever mens vi maler). */
		if (wantPortrait && root.classList.contains('msk-projects-phone-landscape')) return false;
		if (wantLandscape && root.classList.contains('msk-projects-phone-portrait')) return false;
		const c = document.querySelector('.brainstorm-container');
		if (!c) return false;
		const nodes = document.querySelectorAll('.brainstorm-container a.project-node');
		if (nodes.length < 6) return false;
		let positioned = 0;
		let minT = Infinity;
		let maxB = -Infinity;
		let minL = Infinity;
		let maxR = -Infinity;
		let measured = 0;
		nodes.forEach((n) => {
			if (n.style.left) positioned += 1;
			const r = n.getBoundingClientRect();
			/* visibility:hidden under pending — mål stadig geometri (ikke kræv “visible”). */
			if (r.width < 1 && r.height < 1) return;
			measured += 1;
			minT = Math.min(minT, r.top);
			maxB = Math.max(maxB, r.bottom);
			minL = Math.min(minL, r.left);
			maxR = Math.max(maxR, r.right);
		});
		try {
			c.querySelectorAll(
				'.connecting-lines image.hand-drawn-frame, .msk-portrait-ring-overlay'
			).forEach((el) => {
				const r = el.getBoundingClientRect();
				if (r.width < 1 && r.height < 1) return;
				minT = Math.min(minT, r.top);
				maxB = Math.max(maxB, r.bottom);
				minL = Math.min(minL, r.left);
				maxR = Math.max(maxR, r.right);
			});
		} catch (_) {}
		if (measured < 6 && positioned < 6) return false;
		const spanH = Number.isFinite(maxB - minT) ? maxB - minT : 0;
		const spanW = Number.isFinite(maxR - minL) ? maxR - minL : 0;
		const svg = document.querySelector('.connecting-lines');
		const dyn = svg
			? svg.querySelectorAll(
					'image.dynamic-mindmap-line, .dynamic-mindmap-line, .msk-portrait-ring-overlay, image.hand-drawn-frame'
				).length
			: 0;
		if (dyn < 4) return false;

		if (wantPortrait) {
			/* Godkendt phone portræt-grid — ikke LS-canvas / ellipse. */
			if (!root.classList.contains('msk-projects-phone-portrait')) return false;
			if (root.classList.contains('msk-projects-phone-landscape')) return false;
			if (root.classList.contains('msk-projects-phone-ls-ref-canvas')) return false;
			if (!c.classList.contains('projects-mindmap--portrait')) return false;
			if (positioned < 6) return false;
			/* Afvis kun klassisk squashed ~430px-bånd — brug rå viewport-højde (ikke swapped). */
			const rawIh = Math.round(window.innerHeight || 0);
			const tallRef = Math.max(ih, rawIh);
			if (spanH > 0 && spanH < Math.min(tallRef * 0.38, 480)) return false;
			const ch = c.getBoundingClientRect().height;
			if (ch > 40 && ch < Math.min(tallRef * 0.38, 480)) return false;
			const cw = c.getBoundingClientRect().width;
			if (cw > 40 && Math.abs(cw - 932) < 8 && Math.abs(ch - 430) < 8) return false;
			/* Ring-overlays skal findes før Twister/Købajer-streger under hjernen er korrekte. */
			try {
				const rings = c.querySelectorAll('.msk-portrait-ring-overlay.hand-drawn-frame');
				if (rings.length < 6) return false;
				let hasTw = false;
				let hasKob = false;
				let maxW = 0;
				rings.forEach((r) => {
					const href = (r.dataset.nodeHref || '').toLowerCase();
					if (href.indexOf('twister') !== -1) hasTw = true;
					if (href.indexOf('kobajer') !== -1) hasKob = true;
					const w = parseFloat(r.style.width) || 0;
					if (w > maxW) maxW = w;
				});
				if (!hasTw || !hasKob) return false;
				/* p878: cold PT ringe er store; fallback uden lock er ~⅓ — bloker reveal. */
				if (maxW > 0 && maxW < 240) return false;
			} catch (_) {
				return false;
			}
			/* p878: deferred portrait-lock fra phone LS skal være klar før PT-reveal. */
			try {
				mskEnsureProjectsPortraitLockAssetsLoaded();
				if (!mskProjectsPortraitLockRingsReady()) return false;
			} catch (_) {
				return false;
			}
			/* Streger skal følge noder — ellers freeze midt i “streger i luften”. */
			if (!mskProjectsPhoneOrientLinesMatchNodes()) return false;
			return true;
		}

		if (wantLandscape) {
			/* Godkendt phone LS (14 Pro Max ref-canvas) — ikke sideværts portræt / flow-rest. */
			if (!root.classList.contains('msk-projects-phone-landscape')) return false;
			if (root.classList.contains('msk-projects-phone-portrait')) return false;
			if (c.classList.contains('projects-mindmap--portrait')) return false;
			try {
				if (mskProjectsMindmapHasPortraitGridArtifacts()) return false;
			} catch (_) {}
			if (!root.classList.contains('msk-projects-phone-ls-ref-canvas')) {
				try {
					if (typeof mskSyncProjectsPhoneLandscapeFit === 'function') {
						mskSyncProjectsPhoneLandscapeFit();
					}
				} catch (_) {}
				if (!root.classList.contains('msk-projects-phone-ls-ref-canvas')) return false;
			}
			/* Fit skal være sat (p846 contain) — ellers gammelt/CSS-default look. */
			try {
				const fx = parseFloat(root.style.getPropertyValue('--projectsLandscapeFit') || '');
				const fy = parseFloat(root.style.getPropertyValue('--projectsLandscapeFitY') || '');
				if (!(fx > 0.5 && fx <= 0.95 && fy > 0.5 && fy <= 0.95)) return false;
			} catch (_) {
				return false;
			}
			const brain = document.querySelector('.brainstorm-container .brain');
			if (!brain) return false;
			const br = brain.getBoundingClientRect();
			/* Under pending kan size være 0 (content-visibility / mid-layout) — left/top fallback. */
			let bcx = br.left + br.width / 2;
			let bcy = br.top + br.height / 2;
			if (!(br.width >= 8 && br.height >= 8)) {
				const bl = parseFloat(brain.style.left || '');
				const bt = parseFloat(brain.style.top || '');
				const ow = brain.offsetWidth || 0;
				const oh = brain.offsetHeight || 0;
				if (Number.isFinite(bl) && Number.isFinite(bt)) {
					bcx = bl + (ow > 8 ? ow / 2 : 0);
					bcy = bt + (oh > 8 ? oh / 2 : 0);
					/* style.left/top er ofte centrum (translate -50%). */
					if (!(ow > 8 && oh > 8)) {
						bcx = bl;
						bcy = bt;
					}
				} else if (ow > 8 && oh > 8) {
					bcx = (brain.offsetLeft || 0) + ow / 2;
					bcy = (brain.offsetTop || 0) + oh / 2;
				} else {
					return false;
				}
			}
			/* Hjernen midt i LS — flow-rest efter clear sidder typisk til venstre. */
			if (Math.abs(bcx - iw / 2) > iw * 0.28) return false;
			if (Math.abs(bcy - ih / 2) > ih * 0.35) return false;
			/* Mindst 6 noder INDE i viewport — afviser REPOP+NATURLI-bånd hårdt. */
			let inView = 0;
			let hasTw = false;
			let hasKob = false;
			let hasBf = false;
			const namedInView = [];
			nodes.forEach((n) => {
				const r = n.getBoundingClientRect();
				let cx;
				let cy;
				if (r.width >= 4 && r.height >= 4) {
					cx = r.left + r.width / 2;
					cy = r.top + r.height / 2;
				} else {
					const l = parseFloat(n.style.left || '');
					const t = parseFloat(n.style.top || '');
					if (!(Number.isFinite(l) && Number.isFinite(t))) return;
					cx = l;
					cy = t;
				}
				if (cx >= -24 && cx <= iw + 24 && cy >= -24 && cy <= ih + 24) {
					inView += 1;
					const href = (n.getAttribute('href') || '').toLowerCase();
					namedInView.push(href);
					if (href.indexOf('twister') !== -1) hasTw = true;
					if (href.indexOf('kobajer') !== -1) hasKob = true;
					if (href.indexOf('brainfarts') !== -1) hasBf = true;
				}
			});
			if (inView < 6) return false;
			if (!hasTw || !hasKob || !hasBf) return false;
			/* Kun REPOP+NATURLI synlige = broken band. */
			if (
				namedInView.length <= 3 &&
				namedInView.every((h) => h.indexOf('repop') !== -1 || h.indexOf('naturli') !== -1)
			) {
				return false;
			}
			/* Sideværts portræt / kun venstre kolonne (REPOP+NATURLI). */
			/* Når rects er 0 under hide: genberegn span fra style.left/top. */
			let spanWUse = spanW;
			let spanHUse = spanH;
			let minLUse = minL;
			let maxRUse = maxR;
			let minTUse = minT;
			let maxBUse = maxB;
			if (!(spanW > 40 && spanH > 40) || measured < 6) {
				let sMinL = Infinity;
				let sMaxR = -Infinity;
				let sMinT = Infinity;
				let sMaxB = -Infinity;
				let sCount = 0;
				nodes.forEach((n) => {
					const l = parseFloat(n.style.left || '');
					const t = parseFloat(n.style.top || '');
					if (!(Number.isFinite(l) && Number.isFinite(t))) return;
					sCount += 1;
					sMinL = Math.min(sMinL, l);
					sMaxR = Math.max(sMaxR, l);
					sMinT = Math.min(sMinT, t);
					sMaxB = Math.max(sMaxB, t);
				});
				if (sCount >= 6) {
					spanWUse = sMaxR - sMinL;
					spanHUse = sMaxB - sMinT;
					minLUse = sMinL;
					maxRUse = sMaxR;
					minTUse = sMinT;
					maxBUse = sMaxB;
				}
			}
			if (spanWUse < iw * 0.55) return false;
			if (spanHUse < ih * 0.42) return false;
			if (maxRUse < iw * 0.55) return false;
			if (minLUse > iw * 0.4) return false;
			if (spanHUse > ih * 0.92 && spanWUse < iw * 0.7) return false;
			/* Hellere pending end kraftigt clipped — tillad lille edge-slack (fit/safe-area). */
			if (minTUse < -ih * 0.1 || maxBUse > ih + ih * 0.1 || minLUse < -iw * 0.08 || maxRUse > iw + iw * 0.08) {
				return false;
			}
			return true;
		}
		return false;
	} catch (_) {
		return false;
	}
}

/** Afslør KUN når ReadyToReveal — aldrig force af broken/midlertidig design. */
function mskProjectsPhoneOrientRevealIfReady(allowSoftPortrait) {
	try {
		const root = document.documentElement;
		if (!root.classList.contains('msk-projects-phone-orient-pending')) return false;
		let ok = mskProjectsPhoneOrientReadyToReveal();
		/* Efter flere passes: blød portræt-afsløring — stadig kræv streger + rå PT-aspect. */
		if (!ok && allowSoftPortrait) {
			const flags = mskProjectsPhoneOrientWantFlags();
			if (
				flags.wantPortrait &&
				mskProjectsPhoneOrientRawAspectReady(true, false)
			) {
				const c = document.querySelector('.brainstorm-container');
				const positioned = document.querySelectorAll(
					'.brainstorm-container a.project-node[style*="left"]'
				).length;
				const svg = document.querySelector('.connecting-lines');
				const dyn = svg
					? svg.querySelectorAll(
							'image.dynamic-mindmap-line, .dynamic-mindmap-line, .msk-portrait-ring-overlay, image.hand-drawn-frame'
						).length
					: 0;
				const ringEls = c
					? c.querySelectorAll('.msk-portrait-ring-overlay.hand-drawn-frame')
					: [];
				const rings = ringEls.length;
				let maxRingW = 0;
				try {
					ringEls.forEach((el) => {
						const w = parseFloat(el.style.width) || 0;
						if (w > maxRingW) maxRingW = w;
					});
				} catch (_) {}
				try {
					mskEnsureProjectsPortraitLockAssetsLoaded();
				} catch (_) {}
				ok = !!(
					root.classList.contains('msk-projects-phone-portrait') &&
					!root.classList.contains('msk-projects-phone-landscape') &&
					!root.classList.contains('msk-projects-phone-ls-ref-canvas') &&
					c &&
					c.classList.contains('projects-mindmap--portrait') &&
					positioned >= 6 &&
					dyn >= 4 &&
					rings >= 6 &&
					mskProjectsPortraitLockRingsReady() &&
					!(maxRingW > 0 && maxRingW < 240) &&
					mskProjectsPhoneOrientLinesMatchNodes()
				);
			}
		}
		if (!ok) return false;
		/* Efter PT→LS: kort rAF-buffer så clear/ellipse er færdig — ikke lang blank. */
		try {
			const wantLs =
				mskDeviceOrientationIsPortrait() === false ||
				root.classList.contains('msk-projects-phone-landscape');
			const pendingAge = mskPhoneOrientPendingSince ? Date.now() - mskPhoneOrientPendingSince : 9999;
			/* Efter 280ms pending: spring flip-gate over — hellere reveal end stuck blank. */
			if (
				wantLs &&
				pendingAge < 280 &&
				mskPhoneOrientFlipAtMs > 0 &&
				Date.now() - mskPhoneOrientFlipAtMs < 64
			) {
				return false;
			}
		} catch (_) {}
		/* p858: papirlinjer skal være på plads før afsløring (ellers blankt notesbog-papir). */
		try {
			mskEnsureProjectsPaperLinesAfterOrient();
		} catch (_) {}
		const clearInlineHide = (el) => {
			try {
				if (!el || !el.style) return;
				el.style.removeProperty('opacity');
				el.style.removeProperty('visibility');
				el.style.removeProperty('pointer-events');
				el.style.removeProperty('content-visibility');
			} catch (_) {}
		};
		const c = document.querySelector('.brainstorm-container');
		if (c) {
			clearInlineHide(c);
			/* Nuclear hide sætter opacity på ALLE descendants — titler/spans skal også clears. */
			try {
				c.querySelectorAll('*').forEach(clearInlineHide);
			} catch (_) {}
		}
		mskProjectsPhoneOrientEnsureChromeVisible();
		/* Hover-fills + connecting-lines må ikke stjæle taps / blive tvunget synlige. */
		try {
			const c2 = document.querySelector('.brainstorm-container');
			if (c2) {
				c2.style.setProperty('pointer-events', 'none', 'important');
				c2.querySelectorAll('.frame-fill').forEach((el) => {
					try {
						el.classList.remove('is-hovered');
						el.style.setProperty('opacity', '0', 'important');
						el.style.setProperty('visibility', 'hidden', 'important');
						el.style.setProperty('pointer-events', 'none', 'important');
					} catch (_) {}
				});
				c2.querySelectorAll('.brain, .project-node, a.project-node').forEach((el) => {
					try {
						el.style.setProperty('pointer-events', 'auto', 'important');
					} catch (_) {}
				});
			}
		} catch (_) {}
		/* Dropdown skal være lukket efter rotate/reveal — aldrig permanent synlig. */
		try {
			document.body.classList.remove('nav-open');
			const btn = document.querySelector('.nav-toggle');
			if (btn) {
				btn.setAttribute('aria-expanded', 'false');
				btn.setAttribute('aria-label', 'Åbn menu');
			}
			document.querySelectorAll('.nav-menu, .nav-scrim').forEach((el) => {
				el.style.removeProperty('opacity');
				el.style.removeProperty('visibility');
				el.style.removeProperty('pointer-events');
			});
		} catch (_) {}
		try {
			if (typeof closeMobileBurgerMenu === 'function') closeMobileBurgerMenu(true);
		} catch (_) {}
		root.classList.remove('msk-projects-phone-orient-pending', 'msk-mindmap-booting');
		root.classList.add('msk-projects-mindmap-painted');
		/* Phone LS/PT: ready-marker gates CSS — never show without matching approved mode. */
		try {
			const flagsR = mskProjectsPhoneOrientWantFlags();
			if (flagsR.wantLandscape || root.classList.contains('msk-projects-phone-landscape')) {
				root.classList.add('msk-projects-phone-ls-ready');
				root.classList.remove('msk-projects-phone-portrait-no-scroll', 'msk-projects-phone-pt-ready');
			} else {
				root.classList.remove('msk-projects-phone-ls-ready');
				if (flagsR.wantPortrait || root.classList.contains('msk-projects-phone-portrait')) {
					root.classList.add('msk-projects-phone-pt-ready', 'msk-projects-phone-portrait-no-scroll');
				}
			}
		} catch (_) {
			if (root.classList.contains('msk-projects-phone-landscape')) {
				root.classList.add('msk-projects-phone-ls-ready');
				root.classList.remove('msk-projects-phone-pt-ready');
			} else if (root.classList.contains('msk-projects-phone-portrait')) {
				root.classList.add('msk-projects-phone-pt-ready');
			}
		}
		root.dataset.mskMindmapRevealed = '1';
		mskPhoneOrientPendingSince = 0;
		try {
			if (mskPhoneOrientWatchdogTimer) {
				window.clearInterval(mskPhoneOrientWatchdogTimer);
				mskPhoneOrientWatchdogTimer = 0;
			}
		} catch (_) {}
		/* Stop resterende settle-passes — ellers clear/redraw af streger = synlig flash. */
		try {
			mskProjectsOrientSettleGen += 1;
		} catch (_) {}
		mskPhoneOrientLayoutFrozen = true;
		return true;
	} catch (_) {
		return false;
	}
}
try {
	window.mskProjectsPhoneOrientHidePending = mskProjectsPhoneOrientHidePending;
	window.mskProjectsPhoneOrientRevealIfReady = mskProjectsPhoneOrientRevealIfReady;
	window.mskProjectsPhoneOrientReadyToReveal = mskProjectsPhoneOrientReadyToReveal;
} catch (_) {}

/**
 * Ét relayout når rotationen er faldet til ro.
 * Skjul indtil godkendt LS eller portræt er klar — aldrig midlertidig/forkert frame.
 */
let mskProjectsOrientSettleGen = 0;
/** Efter godkendt reveal: ingen flere clear/redraw (synligt streg-hop). */
let mskPhoneOrientLayoutFrozen = false;
/** Mindst ét frame efter aspect-flip før ls-ready — undgå sync reveal af midlertidig layout. */
let mskPhoneOrientFlipAtMs = 0;
function mskProjectsScheduleOrientationRelayout() {
	try {
		/* p884: desktop/tablet — aldrig phone settle/hide (deviceP landscape lækkede pending). */
		if (!mskProjectsPhoneOrientIsPhoneScope()) {
			mskProjectsPhoneOrientClearNonPhoneLeak();
			return;
		}
	} catch (_) {}
	try {
		/* Allerede godkendt design for aktuel orientering — undgå hide/reveal-flicker ved dobbelt resize+orientationchange. */
		const root = document.documentElement;
		if (
			mskPhoneOrientLayoutFrozen &&
			!root.classList.contains('msk-projects-phone-orient-pending') &&
			root.classList.contains('msk-projects-mindmap-painted') &&
			typeof mskProjectsPhoneOrientIsBroken === 'function' &&
			!mskProjectsPhoneOrientIsBroken()
		) {
			const deviceP = mskDeviceOrientationIsPortrait();
			if (
				(deviceP === false &&
					root.classList.contains('msk-projects-phone-landscape') &&
					root.classList.contains('msk-projects-phone-ls-ref-canvas')) ||
				(deviceP === true && root.classList.contains('msk-projects-phone-portrait'))
			) {
				return;
			}
		}
	} catch (_) {}
	const gen = ++mskProjectsOrientSettleGen;
	const t0 = Date.now();
	mskPhoneOrientLayoutFrozen = false;
	try {
		mskEnsurePhonePaperLineNudge();
	} catch (_) {}
	try {
		mskProjectsPhoneOrientHidePending();
	} catch (_) {}
	try {
		mskProjectsPhoneOrientUnlockViewport();
	} catch (_) {}
	try {
		if (document.body && document.body.classList.contains('projects-page')) {
			if (!mskProjectsPhoneOrientIsPhoneScope()) {
				mskProjectsPhoneOrientClearNonPhoneLeak();
				return;
			}
			const flags = mskProjectsPhoneOrientWantFlags();
			const deviceP = flags.wantPortrait ? true : flags.wantLandscape ? false : mskDeviceOrientationIsPortrait();
			const root = document.documentElement;
			if (deviceP === false) {
				root.classList.remove(
					'msk-projects-phone-portrait',
					'msk-projects-phone-portrait-no-scroll',
					'phone-portrait-zoom-stable'
				);
				root.classList.add('msk-projects-phone-landscape');
				try {
					if (mskProjectsMindmapHasPortraitGridArtifacts()) {
						mskProjectsMindmapClearPortraitGridArtifacts();
					}
				} catch (_) {}
				try {
					if (typeof mskSyncProjectsPhoneLandscapeFit === 'function') {
						mskSyncProjectsPhoneLandscapeFit();
					}
				} catch (_) {}
			} else if (deviceP === true) {
				root.classList.remove('msk-projects-phone-landscape', 'msk-projects-phone-ls-ref-canvas');
				root.classList.add(
					'msk-projects-phone-portrait',
					'phone-portrait-zoom-stable'
				);
				/* no-scroll først efter reveal — UnlockViewport skal kunne tø dims. */
				root.classList.remove('msk-projects-phone-portrait-no-scroll');
				try {
					mskClearProjectsPhoneLandscapeRefCanvas();
				} catch (_) {}
			}
			root.classList.add('msk-projects-phone-orient-pending');
			root.classList.remove('msk-projects-mindmap-painted');
			try {
				mskProjectsPhoneOrientHidePending();
			} catch (_) {}
		}
	} catch (_) {}
	const paintPass = () => {
		if (gen !== mskProjectsOrientSettleGen) return;
		if (mskPhoneOrientLayoutFrozen) return;
		const root = document.documentElement;
		/* Allerede afsløret OK design — ingen clear/redraw (det flash’er streger). */
		if (
			!root.classList.contains('msk-projects-phone-orient-pending') &&
			root.classList.contains('msk-projects-mindmap-painted')
		) {
			try {
				if (typeof mskProjectsPhoneOrientIsBroken === 'function' && !mskProjectsPhoneOrientIsBroken()) {
					mskPhoneOrientLayoutFrozen = true;
					return;
				}
				/* Broken (inkl. for små PT-ringe) — tillad flere passes. */
				mskPhoneOrientLayoutFrozen = false;
			} catch (_) {
				return;
			}
		}
		try {
			mskProjectsPhoneOrientUnlockViewport();
		} catch (_) {}
		try {
			mskProjectsPhoneOrientHidePending();
		} catch (_) {}
		if (gen !== mskProjectsOrientSettleGen || mskPhoneOrientLayoutFrozen) return;
		try {
			window.__mskProjectsBypassSpokeFreeze = true;
			window.__mskProjectsForceLayout = true;
			window.__mskProjectsRelayoutNow = true;
			mskProjectsMindmapLastLayoutIw = -1;
			mskProjectsMindmapLastLayoutIh = -1;
		} catch (_) {}
		try {
			mskProjectsMindmapRelayoutAfterTabletOrientation(true);
		} catch (_) {}
		if (gen !== mskProjectsOrientSettleGen || mskPhoneOrientLayoutFrozen) return;
		try {
			mskProjectsPhoneOrientHealthRepair();
		} catch (_) {}
		if (gen !== mskProjectsOrientSettleGen || mskPhoneOrientLayoutFrozen) return;
		try {
			const flags = mskProjectsPhoneOrientWantFlags();
			const deviceP = flags.wantPortrait ? true : flags.wantLandscape ? false : mskDeviceOrientationIsPortrait();
			if (deviceP === false && typeof mskSyncProjectsPhoneLandscapeFit === 'function') {
				mskSyncProjectsPhoneLandscapeFit();
			}
			/* SyncFit må ikke have åbnet opacity — genopret hide før reveal-check. */
			try {
				mskProjectsPhoneOrientHidePending();
			} catch (_) {}
			if (deviceP === true) {
				try {
					mskEnsureProjectsPortraitLockAssetsLoaded();
				} catch (_) {}
				try {
					mskClearProjectsPhoneLandscapeRefCanvas();
				} catch (_) {}
				try {
					if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
						mskApplyPhonePortraitProfileDocument();
					}
				} catch (_) {}
				try {
					mskApplyProjectsPortraitPhoneCanvasStyles();
				} catch (_) {}
				const c = document.querySelector('.brainstorm-container');
				if (c) {
					c.classList.add('projects-mindmap--portrait');
					c.classList.remove('projects-mindmap--phone-canvas');
					/* Sørg for fuld portræt-højde før under-hjerne-streger (ellers stubs). */
					try {
						c.style.setProperty('width', '100%', 'important');
						c.style.setProperty('height', '100%', 'important');
						c.style.setProperty('min-height', '100%', 'important');
						c.style.setProperty('max-height', 'none', 'important');
						c.style.setProperty('transform', 'none', 'important');
					} catch (_) {}
				}
				/* Kun rebuild når canvas er høj nok — ellers tegnes Twister/Købajer som stubs. */
				const cr = c ? c.getBoundingClientRect() : null;
				const ih = window.innerHeight || 0;
				if (cr && cr.height >= Math.min(ih * 0.55, 480)) {
					mskProjectsPhoneOrientForceSpokeRebuild();
				}
				try {
					mskProjectsPhoneOrientHidePending();
				} catch (_) {}
			}
		} catch (_) {}
		if (gen !== mskProjectsOrientSettleGen || mskPhoneOrientLayoutFrozen) return;
		try {
			/* Soft tidligere (p860) — undgå lang blank; LinesMatch stadig preferred. */
			const soft = Date.now() - t0 > 420;
			let revealed = mskProjectsPhoneOrientRevealIfReady(soft);
			if (!revealed && Date.now() - t0 > 700 && typeof mskProjectsPhoneOrientForceRevealSoftApproved === 'function') {
				mskProjectsPhoneOrientForceRevealSoftApproved();
			}
		} catch (_) {}
	};
	const step = () => {
		if (gen !== mskProjectsOrientSettleGen) return;
		try {
			mskProjectsPhoneOrientHidePending();
		} catch (_) {}
		try {
			mskProjectsPhoneOrientUnlockViewport();
		} catch (_) {}
		const box = mskProjectsPhoneOrientEffectiveBox();
		const iw = box.w || window.innerWidth || 0;
		const ih = box.h || window.innerHeight || 0;
		const flags = mskProjectsPhoneOrientWantFlags();
		const tall = ih > iw + 16;
		const wide = iw > ih + 16;
		const rawReady = mskProjectsPhoneOrientRawAspectReady(flags.wantPortrait, flags.wantLandscape);
		/* p862: paint mens skjult må bruge EffectiveBox/stuck — reveal gates kræver rå aspect. */
		let dimsReady = tall || wide || !!box.stuck || rawReady;
		if (flags.wantPortrait || flags.wantLandscape) {
			dimsReady = rawReady || !!box.stuck || Date.now() - t0 > 500;
		}
		if (!dimsReady && Date.now() - t0 < 1200) {
			window.requestAnimationFrame(step);
			return;
		}
		paintPass();
		/* Flere passes mens skjult — inkl. lange retries til iOS dims lander. */
		[40, 100, 220, 400, 650, 950, 1400, 2200, 3500, 5000, 7000].forEach((ms) => {
			window.setTimeout(() => {
				if (gen !== mskProjectsOrientSettleGen || mskPhoneOrientLayoutFrozen) return;
				try {
					mskProjectsPhoneOrientUnlockViewport();
				} catch (_) {}
				paintPass();
			}, ms);
		});
	};
	window.requestAnimationFrame(step);
}
try {
	window.mskProjectsScheduleOrientationRelayout = mskProjectsScheduleOrientationRelayout;
} catch (_) {}
/* p860/p861: deferred script load efter flip — kick settle + health hvis early-hide satte pending. */
try {
	if (document.body && document.body.classList.contains('projects-page')) {
		/* p884: ryd desktop-leak før health/settle (Schedule brugte deviceP uden phone-scope). */
		mskProjectsPhoneOrientClearNonPhoneLeak();
		mskProjectsPhoneOrientArmHealthPoll();
		if (
			mskProjectsPhoneOrientIsPhoneScope() &&
			document.documentElement.classList.contains('msk-projects-phone-orient-pending')
		) {
			if (!mskPhoneOrientPendingSince) mskPhoneOrientPendingSince = Date.now();
			mskProjectsPhoneOrientArmWatchdog();
			mskProjectsScheduleOrientationRelayout();
		}
	}
} catch (_) {}

/** Seed papir-nudge + stabil cover-størrelse (max-side) — uændret ved LS↔PT. */
function mskEnsurePhonePaperLineNudge() {
	try {
		const de = document.documentElement;
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const phone =
			de.classList.contains('msk-projects-phone-portrait') ||
			de.classList.contains('msk-projects-phone-landscape') ||
			!!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport()) ||
			!!(typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport());
		if (!phone) return;
		if (!de.style.getPropertyValue('--mskPaperLineNudge')) {
			let mul = parseFloat(de.style.getPropertyValue('--pLabelMul') || '');
			if (!(mul > 0.05 && mul < 3)) {
				/* Match projects-phone-portrait-profiles REF (~390/1024*0.98). */
				mul = (390 / 1024) * 0.98;
			}
			de.style.setProperty('--mskPaperLineNudge', Math.round(-22 * mul * 100) / 100 + 'px');
		}
		/* Lås cover til mindst max(skærmkanter) — må gerne vokse, aldrig skrumpe ved rotation. */
		const side = Math.ceil(
			Math.max(
				window.innerWidth || 0,
				window.innerHeight || 0,
				(window.screen && window.screen.width) || 0,
				(window.screen && window.screen.height) || 0,
				932,
				1024
			)
		);
		const prev = parseFloat(de.style.getPropertyValue('--mskPaperCover') || '') || 0;
		if (!(prev >= side)) {
			de.style.setProperty('--mskPaperCover', side + 'px');
		}
	} catch (_) {}
}

/** Papirlinjer + højde efter rotation — ellers forsvinder linje-designet (LS→portræt). */
function mskEnsureProjectsPaperLinesAfterOrient() {
	try {
		mskEnsurePhonePaperLineNudge();
	} catch (_) {}
	try {
		const de = document.documentElement;
		const vv = window.visualViewport;
		let h = Math.max(
			window.innerHeight || 0,
			de.clientHeight || 0,
			(vv && vv.height) || 0,
			200
		);
		let w = Math.max(
			window.innerWidth || 0,
			de.clientWidth || 0,
			(vv && vv.width) || 0,
			200
		);
		const deviceP = mskDeviceOrientationIsPortrait();
		/* Stuck dims efter rotation: byt så papiret mindst dækker den rigtige akse. */
		if (deviceP === true && w > h + 16) {
			const t = w;
			w = h;
			h = Math.max(h, t);
		} else if (deviceP === false && h > w + 16) {
			const t = h;
			h = w;
			w = Math.max(w, t);
		}
		h = Math.round(h);
		w = Math.round(w);
		/* Under orient-pending: undgå at ændre --sketchPaperMinH (kan reflow’e synlige papirstreger). */
		if (!de.classList.contains('msk-projects-phone-orient-pending')) {
			de.style.setProperty('--sketchPaperMinH', h + 'px');
			de.style.setProperty('--vh', h + 'px');
			de.style.setProperty('--vw', w + 'px');
		}
	} catch (_) {}
	try {
		const oldCanvas = document.getElementById('msk-sketch-paper-lines');
		if (oldCanvas) oldCanvas.remove();
	} catch (_) {}
	try {
		/*
		 * Genbrug papir-lag — never remove/recreate eller re-set background-image
		 * under settle (flash’er synlige notesbog-streger LS→portræt).
		 */
		let layer = document.getElementById('msk-paper-lines-layer');
		let needDraw = !layer;
		const phonePaperEarly =
			document.documentElement.classList.contains('msk-projects-phone-portrait') ||
			document.documentElement.classList.contains('msk-projects-phone-landscape') ||
			document.documentElement.classList.contains('msk-projects-phone-orient-pending');
		if (layer) {
			const halves = layer.querySelectorAll('.msk-paper-lines-layer__half');
			const half = halves[0];
			const hbg = half ? (half.style.backgroundImage || window.getComputedStyle(half).backgroundImage || '') : '';
			const visible =
				layer.style.visibility !== 'hidden' &&
				layer.style.display !== 'none' &&
				layer.style.opacity !== '0';
			if (!half || halves.length < 2 || hbg.indexOf('repeating-linear-gradient') === -1) {
				needDraw = true;
			} else if (visible) {
				/* Allerede tegnet — kun lås phone cover-geometri (ingen background-touch). */
				if (phonePaperEarly) {
					if (document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')) {
						try {
							mskSyncProjectsPhonePortraitPaperFit();
						} catch (_) {}
					} else {
						const cover =
							document.documentElement.style.getPropertyValue('--mskPaperCover') || '100vmax';
						layer.style.setProperty('inset', 'auto', 'important');
						layer.style.setProperty('left', '0', 'important');
						layer.style.setProperty('top', '0', 'important');
						layer.style.setProperty('width', cover, 'important');
						layer.style.setProperty('height', cover, 'important');
						layer.style.setProperty('min-width', cover, 'important');
						layer.style.setProperty('min-height', cover, 'important');
					}
				}
				return;
			}
		}
		if (needDraw) {
			try {
				if (layer) layer.remove();
			} catch (_) {}
			mskSketchbookPaperLinesDraw();
			layer = document.getElementById('msk-paper-lines-layer');
		}
		if (!layer) return;
		const phonePaper =
			document.documentElement.classList.contains('msk-projects-phone-portrait') ||
			document.documentElement.classList.contains('msk-projects-phone-landscape') ||
			document.documentElement.classList.contains('msk-projects-phone-orient-pending');
		/* Kun synlighed — phone: aldrig inset/100% (det skifter størrelse ved rotation = streg-hop). */
		layer.style.setProperty('display', 'flex', 'important');
		layer.style.setProperty('visibility', 'visible', 'important');
		layer.style.setProperty('opacity', '1', 'important');
		layer.style.setProperty('z-index', '2', 'important');
		layer.style.setProperty('position', 'fixed', 'important');
		layer.style.setProperty('pointer-events', 'none', 'important');
		if (phonePaper) {
			if (document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')) {
				try {
					mskSyncProjectsPhonePortraitPaperFit();
				} catch (_) {}
			} else {
				const cover =
					document.documentElement.style.getPropertyValue('--mskPaperCover') || '100vmax';
				layer.style.setProperty('inset', 'auto', 'important');
				layer.style.setProperty('left', '0', 'important');
				layer.style.setProperty('top', '0', 'important');
				layer.style.setProperty('right', 'auto', 'important');
				layer.style.setProperty('bottom', 'auto', 'important');
				layer.style.setProperty('width', cover, 'important');
				layer.style.setProperty('height', cover, 'important');
				layer.style.setProperty('min-width', cover, 'important');
				layer.style.setProperty('min-height', cover, 'important');
			}
		} else {
			layer.style.setProperty('inset', '0', 'important');
			layer.style.setProperty('width', '100%', 'important');
			layer.style.setProperty('height', '100%', 'important');
			layer.style.setProperty('min-height', '100dvh', 'important');
		}
		layer.querySelectorAll('.msk-paper-lines-layer__half').forEach((el) => {
			const cur = el.style.backgroundImage || '';
			if (cur.indexOf('repeating-linear-gradient') === -1) {
				const isLeft = el.classList.contains('msk-paper-lines-layer__half--left');
				const gradL =
					'repeating-linear-gradient(to bottom, transparent 0, transparent 22px, rgba(208,208,208,0.88) 22px, rgba(208,208,208,0.88) 24px, rgba(224,224,224,0.62) 24px, rgba(224,224,224,0.62) 25px)';
				const gradR =
					'repeating-linear-gradient(to bottom, transparent 0, transparent 22px, rgba(213,213,213,0.88) 22px, rgba(213,213,213,0.88) 24px, rgba(224,224,224,0.62) 24px, rgba(224,224,224,0.62) 25px)';
				el.style.setProperty('background-image', isLeft ? gradL : gradR, 'important');
				el.style.setProperty('background-size', '100% 25px', 'important');
				el.style.setProperty('background-repeat', 'repeat', 'important');
			}
			el.style.setProperty('display', 'block', 'important');
			el.style.setProperty('opacity', '1', 'important');
			el.style.setProperty('visibility', 'visible', 'important');
			el.style.setProperty('height', '100%', 'important');
			el.style.setProperty('min-height', '100%', 'important');
			el.style.setProperty('flex', '1 1 50%', 'important');
			el.style.setProperty('width', '50%', 'important');
		});
	} catch (_) {}
}

/** Gentag ellipse/portræt-layout efter rotation (Safari/Chrome giver ofte forkerte mål i første frame). */
function mskProjectsPhoneOrientFollowUpRelayout(kind) {
	const delays = kind === 'phone-ls' ? [40, 160, 380, 700, 1100] : [40, 180, 420, 900];
	delays.forEach((ms) => {
		window.setTimeout(() => {
			try {
				if (!document.body || !document.body.classList.contains('projects-page')) return;
				if (mskPhoneOrientLayoutFrozen) return;
				const root = document.documentElement;
				/* Synligt OK design: ingen force-redraw (flash’er streger). */
				if (
					!root.classList.contains('msk-projects-phone-orient-pending') &&
					root.classList.contains('msk-projects-mindmap-painted') &&
					typeof mskProjectsPhoneOrientIsBroken === 'function' &&
					!mskProjectsPhoneOrientIsBroken()
				) {
					mskPhoneOrientLayoutFrozen = true;
					return;
				}
				const wantLs = kind === 'phone-ls';
				const isLs = !!(typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport());
				const isPt = !!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport());
				if (wantLs && !isLs) return;
				if (!wantLs && !isPt) return;
				mskEnsureProjectsPaperLinesAfterOrient();
				if (wantLs) {
					try {
						mskPhoneLsFitFreeze = null;
					} catch (_) {}
					try {
						mskSyncProjectsPhoneLandscapeFit();
					} catch (_) {}
					try {
						mskProjectsPhoneOrientHidePending();
					} catch (_) {}
					try {
						if (mskProjectsMindmapHasPortraitGridArtifacts()) {
							mskProjectsMindmapClearPortraitGridArtifacts();
						}
					} catch (_) {}
				} else {
					try {
						mskClearProjectsPhoneLandscapeRefCanvas();
					} catch (_) {}
					try {
						if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
							mskApplyPhonePortraitProfileDocument();
						}
					} catch (_) {}
					try {
						mskApplyProjectsPortraitPhoneCanvasStyles();
					} catch (_) {}
					const c = document.querySelector('.brainstorm-container');
					if (c) c.classList.add('projects-mindmap--portrait');
					try {
						const paper = document.getElementById('msk-paper-lines-layer');
						if (paper) {
							paper.style.setProperty('display', 'flex', 'important');
							paper.style.setProperty('visibility', 'visible', 'important');
							paper.style.setProperty('opacity', '1', 'important');
						}
					} catch (_) {}
				}
				window.__mskProjectsBypassSpokeFreeze = true;
				window.__mskProjectsForceLayout = true;
				window.__mskProjectsRelayoutNow = true;
				try {
					mskProjectsMindmapLastLayoutIw = -1;
					mskProjectsMindmapLastLayoutIh = -1;
				} catch (_) {}
				if (typeof window.__mskProjectsRelayout === 'function') {
					window.__mskProjectsRelayout(true);
				}
				document.documentElement.dispatchEvent(new CustomEvent('msk-relayout-projects-mindmap'));
				/* Hvis clear/race stadig efterlod flow-layout eller papir uden linjer — reparér. */
				try {
					mskProjectsPhoneOrientHealthRepair();
				} catch (_) {}
			} catch (_) {}
		}, ms);
	});
}

/** Tablet/telefon rotation: opdatér html-klasser og tegn det matchende design én gang. */
function mskProjectsMindmapRelayoutAfterTabletOrientation(force) {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const root = document.documentElement;
		const enteringLandscape = !!mskIsProjectsTabletLandscapeViewport();
		const enteringPortrait = !enteringLandscape && !!mskIsProjectsTabletPortraitViewport();
		const enteringPhoneLandscape = !!mskIsProjectsPhoneLandscapeViewport();
		const enteringPhonePortrait =
			!enteringPhoneLandscape && !!mskIsProjectsPhonePortraitViewport();
		mskApplyProjectsIpadLandscapeDocumentMode();
		mskEnsureProjectsPaperLinesAfterOrient();
		if (enteringLandscape) {
			root.classList.remove(
				'msk-mindmap-booting',
				'msk-projects-ipad-portrait',
				'msk-projects-ipad-portrait-no-scroll'
			);
			root.classList.add('msk-projects-mindmap-painted');
			const c = document.querySelector('.brainstorm-container');
			if (c) {
				c.classList.remove('projects-mindmap--portrait');
				c.dataset.mskRevealed = '1';
			}
			try {
				if (typeof window.mskProjectsIpadLsClearLeftSpokeLocks === 'function') {
					window.mskProjectsIpadLsClearLeftSpokeLocks();
				}
			} catch (_) {}
		} else if (enteringPhoneLandscape) {
			/* Telefon portræt → landskab: fjern portræt-grid + profil så ellipse fylder viewport */
			root.classList.remove(
				'msk-projects-phone-portrait',
				'msk-projects-phone-portrait-no-scroll',
				'phone-portrait-zoom-stable',
				'msk-mindmap-booting'
			);
			/* Ikke mindmap-painted her — RevealIfReady styrer afsløring (ellers flash REPOP+NATURLI). */
			root.classList.add('msk-projects-phone-landscape');
			root.classList.remove('msk-projects-mindmap-painted');
			root.classList.add('msk-projects-phone-orient-pending');
			try {
				mskPhoneLsFitFreeze = null;
			} catch (_) {}
			try {
				mskClearPhonePortraitProfileDocument();
			} catch (_) {}
			/* Altid clear — ellers stables REPOP/NATURLI øverst uden left/top (billede 2). */
			try {
				mskProjectsMindmapClearPortraitGridArtifacts();
			} catch (_) {}
			try {
				mskClearProjectsPortraitPhoneCanvasStyles();
			} catch (_) {}
			try {
				mskSyncProjectsPhoneLandscapeFit();
			} catch (_) {}
			try {
				mskProjectsPhoneOrientHidePending();
			} catch (_) {}
			const c = document.querySelector('.brainstorm-container');
			if (c) {
				c.classList.remove('projects-mindmap--portrait', 'projects-mindmap--phone-canvas');
				/* Afvent RevealIfReady — ikke markér revealed midt i settle. */
				try {
					delete c.dataset.mskRevealed;
				} catch (_) {
					c.dataset.mskRevealed = '0';
				}
			}
			/* Efter clear: tving ellipse-layout (ellers forbliver noder uden left/top) */
			try {
				window.__mskProjectsBypassSpokeFreeze = true;
				window.__mskProjectsForceLayout = true;
				window.__mskProjectsRelayoutNow = true;
			} catch (_) {}
			mskProjectsPhoneOrientFollowUpRelayout('phone-ls');
		} else if (enteringPortrait) {
			root.classList.remove(
				'msk-projects-ipad-landscape',
				'msk-projects-ipad-landscape-no-scroll',
				'msk-mindmap-booting'
			);
			root.classList.add('msk-projects-ipad-portrait-no-scroll');
			mskClearTwisterIpadLandscapeTitleNudge();
			/* Landskab-låste Byens/Brainfarts-eger må ikke overleve i portræt (tynd reststreg). */
			try {
				if (typeof window.mskProjectsIpadLsClearLeftSpokeLocks === 'function') {
					window.mskProjectsIpadLsClearLeftSpokeLocks();
				}
			} catch (_) {}
			try {
				const svg = document.querySelector('.connecting-lines');
				if (svg) {
					svg
						.querySelectorAll(
							'image.byens-brain-line, image.brainfarts-brain-line, .byens-brain-line, .brainfarts-brain-line'
						)
						.forEach((el) => {
							try {
								el.remove();
							} catch (_) {}
						});
				}
			} catch (_) {}
		} else if (enteringPhonePortrait) {
			/* Telefon landskab → portræt: ryd LS-canvas så papirlinjer + grid-streger tegnes igen */
			try {
				mskPhoneLsFitFreeze = null;
			} catch (_) {}
			try {
				mskClearProjectsPhoneLandscapeRefCanvas();
			} catch (_) {}
			root.classList.remove(
				'msk-projects-phone-landscape',
				'msk-projects-phone-ls-ref-canvas',
				'msk-mindmap-booting'
			);
			/* Ikke mindmap-painted her — RevealIfReady styrer afsløring (undgår streg-hop midt i settle). */
			root.classList.add(
				'msk-projects-phone-portrait',
				'msk-projects-phone-portrait-no-scroll',
				'phone-portrait-zoom-stable'
			);
			/* p870: strip painted kun mens pending — ikke efter pt-ready (cold-load blink). */
			if (
				root.classList.contains('msk-projects-phone-orient-pending') ||
				!root.classList.contains('msk-projects-phone-pt-ready')
			) {
				root.classList.remove('msk-projects-mindmap-painted');
			}
			try {
				if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
					mskApplyPhonePortraitProfileDocument();
				}
			} catch (_) {}
			try {
				mskApplyProjectsPortraitPhoneCanvasStyles();
			} catch (_) {}
			const c = document.querySelector('.brainstorm-container');
			if (c) {
				c.classList.add('projects-mindmap--portrait');
				c.classList.remove('projects-mindmap--phone-canvas');
				c.dataset.mskRevealed = '1';
			}
			try {
				const svg = document.querySelector('.connecting-lines');
				if (svg) {
					try {
						delete svg.dataset.mskDynamicGraphicsBuilt;
					} catch (_) {}
				}
			} catch (_) {}
			mskEnsureProjectsPaperLinesAfterOrient();
			mskProjectsPhoneOrientFollowUpRelayout('phone-pt');
		}
		try {
			window.__mskProjectsBypassSpokeFreeze = true;
			window.__mskProjectsForceLayout = true;
			window.__mskProjectsRelayoutNow = true;
		} catch (_) {}
		try {
			if (typeof window.__mskProjectsRelayout === 'function') {
				window.__mskProjectsRelayout(!!force);
			}
		} catch (_) {}
		try {
			root.dispatchEvent(new CustomEvent('msk-relayout-projects-mindmap'));
		} catch (_) {}
		mskEnsureProjectsPaperLinesAfterOrient();
		if (enteringLandscape) {
			try {
				if (typeof window.mskProjectsIpadLsResyncByensBrainfartsAfterOrient === 'function') {
					window.mskProjectsIpadLsResyncByensBrainfartsAfterOrient();
				}
			} catch (_) {}
		}
	} catch (_) {}
}

try {
	window.mskProjectsMindmapRelayoutAfterTabletOrientation = mskProjectsMindmapRelayoutAfterTabletOrientation;
} catch (_) {}

const MSK_BRAINFARTS_IPAD_SIGN_OPACITY = 0.74;

/** iPad landskab: gennemsigtighed på SVG-trekant (CSS kan ikke ramme pga. opacity:1 på alle image). */
function mskSyncBrainfartsIpadConstructionSignOpacity() {
	try {
		if (!mskIsProjectsTabletLandscapeViewport()) return;
		const svg = document.querySelector('.brainstorm-container .connecting-lines');
		if (!svg) return;
		const op = String(MSK_BRAINFARTS_IPAD_SIGN_OPACITY);
		svg.querySelectorAll('.brainfarts-ipad-construction-wrap').forEach((wrap) => {
			try {
				wrap.setAttribute('opacity', op);
				wrap.style.setProperty('opacity', op, 'important');
				wrap.style.setProperty('mix-blend-mode', 'multiply', 'important');
				wrap.style.setProperty('pointer-events', 'none', 'important');
			} catch (_) {}
		});
		svg.querySelectorAll('image.brainfarts-ipad-construction-sign').forEach((img) => {
			try {
				img.setAttribute('opacity', op);
				img.style.setProperty('opacity', op, 'important');
				img.style.setProperty('mix-blend-mode', 'normal', 'important');
				img.style.setProperty('pointer-events', 'none', 'important');
			} catch (_) {}
		});
	} catch (_) {}
}

/** iPad landskab: fjern HTML-dublet — trekant tegnes kun som SVG i createHandDrawnFrames. */
function mskApplyBrainfartsIpadLandscapeConstructionSign() {
	try {
		if (!mskIsProjectsTabletLandscapeViewport()) return;
		const container = document.querySelector('.brainstorm-container');
		if (!container || container.classList.contains('projects-mindmap--portrait')) return;
		const bf = container.querySelector('a[href*="brainfarts"], .project-node[href*="brainfarts"]');
		if (!bf) return;
		bf.querySelectorAll('.brainfarts-build__sign--inline, .brainfarts-construction-line--inline').forEach((el) => {
			try {
				el.remove();
			} catch (_) {}
		});
	} catch (_) {}
}

/** iPad landskab: UNGE MOD UV — desktop-størrelse (ingen ekstra scale). */
function mskApplyUngeModUvIpadLandscapeTitleNudge() {
	try {
		if (!mskIsProjectsTabletLandscapeViewport()) return;
		mskClearUngeModUvIpadLandscapeTitleNudge();
	} catch (_) {}
}

function mskClearUngeModUvIpadLandscapeTitleNudge() {
	try {
		const img = document.querySelector(
			'.brainstorm-container a.project-node[href*="unge-mod-uv"] .project-node__title-img--unge-mod-uv'
		);
		if (!img) return;
		img.style.removeProperty('transform');
		img.style.removeProperty('transform-origin');
		img.style.removeProperty('max-width');
		img.style.removeProperty('width');
	} catch (_) {}
}

/** iPad landskab: DUREX — desktop-størrelse (ingen ekstra scale). */
function mskApplyDurexIpadLandscapeTitleNudge() {
	try {
		if (!mskIsProjectsTabletLandscapeViewport()) return;
		mskClearDurexIpadLandscapeTitleNudge();
	} catch (_) {}
}

function mskClearDurexIpadLandscapeTitleNudge() {
	try {
		const img = document.querySelector(
			'.brainstorm-container a.project-node[href*="durex"] .project-node__title-img--durex'
		);
		if (!img) return;
		img.style.removeProperty('transform');
		img.style.removeProperty('transform-origin');
		img.style.removeProperty('max-width');
		img.style.removeProperty('width');
		img.style.removeProperty('margin-left');
		img.style.removeProperty('margin-right');
	} catch (_) {}
}

/** iPad landskab: centrér TWISTER-ordet i den tegnede oval (kun img-transform, så ringen ikke flytter sig). */
function mskApplyTwisterIpadLandscapeTitleNudge() {
	try {
		const img = document.querySelector(
			'.brainstorm-container a.project-node[href*="twister"] .project-node__title-img--twister, .brainstorm-container .project-node[href*="twister"] .project-node__title-img--twister'
		);
		if (!img) return;
		const tabletLs =
			!!mskIsProjectsTabletLandscapeViewport() ||
			document.documentElement.classList.contains('msk-projects-ipad-landscape') ||
			document.documentElement.classList.contains('msk-projects-ipad-landscape-no-scroll');
		if (!tabletLs) {
			mskClearTwisterIpadLandscapeTitleNudge();
			return;
		}
		const wrap = img.closest('.project-node__title');
		if (wrap) {
			wrap.style.setProperty('display', 'block', 'important');
			wrap.style.setProperty('padding-top', '0', 'important');
			wrap.style.setProperty('padding-bottom', '0', 'important');
		}
		img.style.setProperty('transform-origin', 'center top', 'important');
		img.style.setProperty('top', '0', 'important');
		img.style.setProperty('margin-top', '0', 'important');
		img.style.setProperty('transform', 'translateY(22px) scaleX(1.05)', 'important');
	} catch (_) {}
}
try {
	window.mskApplyTwisterIpadLandscapeTitleNudge = mskApplyTwisterIpadLandscapeTitleNudge;
} catch (_) {}

function mskClearTwisterIpadLandscapeTitleNudge() {
	try {
		const img = document.querySelector(
			'.brainstorm-container a.project-node[href*="twister"] .project-node__title-img--twister, .brainstorm-container .project-node[href*="twister"] .project-node__title-img--twister'
		);
		if (!img) return;
		const wrap = img.closest('.project-node__title');
		if (wrap) {
			wrap.style.removeProperty('display');
			wrap.style.removeProperty('padding-top');
			wrap.style.removeProperty('padding-bottom');
		}
		img.style.removeProperty('transform');
		img.style.removeProperty('transform-origin');
		img.style.removeProperty('top');
		img.style.removeProperty('margin-top');
		img.style.removeProperty('padding-top');
	} catch (_) {}
}

(function mskProjectsIpadLandscapeBootstrap() {
	let lastAspect = '';
	function aspectKey() {
		/* p861: device-orient først — ellers misser flip når inner* er stuck. */
		try {
			const deviceP = mskDeviceOrientationIsPortrait();
			if (deviceP === false) return 'ls';
			if (deviceP === true) return 'pt';
		} catch (_) {}
		const iw = window.innerWidth || 0;
		const ih = window.innerHeight || 0;
		return iw > ih + 16 ? 'ls' : ih > iw + 16 ? 'pt' : 'sq';
	}
	function onAspectMaybeFlip() {
		try {
			if (!document.body || !document.body.classList.contains('projects-page')) return;
			/* Først: dims → aspect-class (Safari orientation-media lag). */
			try {
				mskProjectsPhoneSyncAspectClass();
			} catch (_) {}
			const next = aspectKey();
			if (!next || next === 'sq') return;
			if (lastAspect && lastAspect !== next) {
				try {
					mskPhoneOrientFlipAtMs = Date.now();
				} catch (_) {}
				try {
					document.documentElement.classList.remove(
						'msk-projects-phone-ls-ready',
						'msk-projects-phone-pt-ready'
					);
				} catch (_) {}
				try {
					mskProjectsPhoneOrientHidePending();
				} catch (_) {}
				/* Dobbelt rAF: bekræft hide før settle-paint. */
				try {
					window.requestAnimationFrame(() => {
						try {
							mskProjectsPhoneOrientHidePending();
							mskProjectsPhoneSyncAspectClass();
						} catch (_) {}
						window.requestAnimationFrame(() => {
							try {
								mskProjectsPhoneOrientHidePending();
							} catch (_) {}
						});
					});
				} catch (_) {}
				try {
					mskProjectsScheduleOrientationRelayout();
				} catch (_) {}
			}
			lastAspect = next;
		} catch (_) {}
	}
	function tick() {
		onAspectMaybeFlip();
		mskApplyProjectsIpadLandscapeDocumentMode();
	}
	function onOrientation() {
		try {
			mskPhoneOrientFlipAtMs = Date.now();
		} catch (_) {}
		try {
			document.documentElement.classList.remove(
				'msk-projects-phone-ls-ready',
				'msk-projects-phone-pt-ready'
			);
		} catch (_) {}
		try {
			if (typeof window.mskProjectsPhoneOrientEarlyHide === 'function') {
				window.mskProjectsPhoneOrientEarlyHide('orientation');
			}
		} catch (_) {}
		try {
			mskProjectsPhoneSyncAspectClass();
		} catch (_) {}
		try {
			mskProjectsPhoneOrientHidePending();
		} catch (_) {}
		try {
			window.requestAnimationFrame(() => {
				try {
					mskProjectsPhoneOrientHidePending();
				} catch (_) {}
			});
		} catch (_) {}
		mskProjectsScheduleOrientationRelayout();
	}
	lastAspect = aspectKey();
	try {
		mskProjectsPhoneSyncAspectClass();
	} catch (_) {}
	tick();
	window.addEventListener('resize', tick);
	window.addEventListener('orientationchange', onOrientation);
	try {
		if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
			window.screen.orientation.addEventListener('change', onOrientation);
		}
	} catch (_) {}
	try {
		if (window.visualViewport) {
			window.visualViewport.addEventListener('resize', onAspectMaybeFlip, { passive: true });
		}
	} catch (_) {}
	document.addEventListener('DOMContentLoaded', tick);
})();

/** Telefon LS + portræt: BRAINFARTS lag — rød streg øverst, tekst midt, trekant nederst. */
function mskEnsureBrainfartsPhoneLandscapeInlineSign() {
	try {
		const phoneLs =
			!!(typeof mskIsProjectsPhoneLandscapeViewport === 'function' && mskIsProjectsPhoneLandscapeViewport()) ||
			!!(typeof mskIsProjectsShortLandscapeViewport === 'function' && mskIsProjectsShortLandscapeViewport());
		const phonePortrait =
			!!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport()) ||
			document.documentElement.classList.contains('msk-projects-phone-portrait');
		if (!phoneLs && !phonePortrait) return;
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		const bf = container.querySelector('a[href*="brainfarts"], .project-node[href*="brainfarts"]');
		if (!bf) return;
		try {
			bf.style.setProperty('position', 'relative', 'important');
		} catch (_) {}

		/* Lag 3 (nederst): trekant */
		let img = bf.querySelector('.brainfarts-build__sign--inline');
		if (!img) {
			img = document.createElement('img');
			img.className = 'brainfarts-build__sign--inline';
			img.alt = '';
			img.draggable = false;
			img.setAttribute('aria-hidden', 'true');
			bf.appendChild(img);
		}
		img.src = `assets/${encodeURIComponent('Under ombygning.webp')}`;
		img.style.setProperty('display', 'block', 'important');
		img.style.setProperty('visibility', 'visible', 'important');
		img.style.setProperty('opacity', phonePortrait ? '0.62' : '0.88', 'important');
		img.style.setProperty('position', 'absolute', 'important');
		img.style.setProperty('left', '50%', 'important');
		img.style.setProperty('top', '48%', 'important');
		img.style.setProperty('transform', 'translate(-50%, -50%) rotate(-1deg)', 'important');
		/* Trekant i cirklen — lidt under “fyld” */
		img.style.setProperty('width', phonePortrait ? '64%' : '66%', 'important');
		img.style.setProperty('max-width', 'none', 'important');
		img.style.setProperty('height', 'auto', 'important');
		img.style.setProperty('z-index', '2', 'important');
		img.style.setProperty('pointer-events', 'none', 'important');

		/* Lag: trekant nederst → rød streg → BRAINFARTS øverst */
		const title = bf.querySelector('.project-node__title');
		if (title) {
			title.style.setProperty('position', 'relative', 'important');
			title.style.setProperty('z-index', '10', 'important');
			title.style.setProperty('transform', 'translateY(6px)', 'important');
		}
		const titleImg = bf.querySelector('.project-node__title-img--brainfarts');
		if (titleImg) {
			if (phonePortrait) {
				/* p823: lad CSS-lock styre scale (translateY(0) slettede scale i p822) */
				titleImg.style.removeProperty('transform');
			} else {
				titleImg.style.setProperty('transform', 'translateY(0)', 'important');
			}
		}
		try {
			bf.style.setProperty('z-index', '20', 'important');
		} catch (_) {}

		let line = bf.querySelector('.brainfarts-construction-line--inline');
		if (!line) {
			line = document.createElement('img');
			line.className = 'brainfarts-construction-line--inline';
			line.alt = '';
			line.draggable = false;
			line.setAttribute('aria-hidden', 'true');
			bf.appendChild(line);
		}
		line.src = `assets/${encodeURIComponent('rød linje.webp')}`;
		line.style.setProperty('display', 'block', 'important');
		line.style.setProperty('visibility', 'visible', 'important');
		line.style.setProperty('opacity', '0.9', 'important');
		line.style.setProperty('position', 'absolute', 'important');
		line.style.setProperty('left', '50%', 'important');
		line.style.setProperty('top', '50%', 'important');
		/* Mere stejl: top-enden længere op */
		line.style.setProperty('transform', 'translate(-50%, -50%) rotate(-50deg)', 'important');
		line.style.setProperty('width', phonePortrait ? '98%' : '112%', 'important');
		line.style.setProperty('max-width', 'none', 'important');
		line.style.setProperty('height', 'auto', 'important');
		line.style.setProperty('z-index', '6', 'important');
		line.style.setProperty('pointer-events', 'none', 'important');

		/* Skjul SVG-kopi så vi ikke får dobbelt streg */
		container.querySelectorAll('.brainfarts-construction-line').forEach((el) => {
			try {
				el.style.setProperty('display', 'none', 'important');
				el.style.setProperty('visibility', 'hidden', 'important');
				el.style.setProperty('opacity', '0', 'important');
			} catch (_) {}
		});

		const build = container.querySelector('.brainfarts-build');
		if (build) {
			build.style.setProperty('display', 'none', 'important');
			build.style.setProperty('visibility', 'hidden', 'important');
			build.style.setProperty('opacity', '0', 'important');
		}
	} catch (_) {}
}

/** Telefon landskab: Kravling 2025 inde i REPOP-cirklen (ikke fritstående badge). */
function mskEnsureKravlingPhoneLandscapeInlineBadge() {
	try {
		if (mskIsProjectsTabletLandscapeViewport()) return;
		if (!mskIsProjectsPhoneLandscapeViewport() && !mskIsProjectsShortLandscapeViewport()) return;
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		const repop = container.querySelector('a[href*="repop"], .project-node[href*="repop"]');
		if (!repop) return;
		/* Behold absolute — relative + top-px skubber noden væk fra ellipse-center */
		let el = repop.querySelector('.kravling-nomineret-badge--inline');
		if (!el) {
			el = document.createElement('div');
			el.className = 'kravling-nomineret-badge kravling-nomineret-badge--inline';
			el.setAttribute('aria-hidden', 'true');
			el.innerHTML = `
				<div class="kravling-line1">KRAVLINGPRISEN</div>
				<div class="kravling-line2">NOMINERET</div>
				<div class="kravling-line3">2025</div>
			`;
			repop.appendChild(el);
		}
		el.style.setProperty('display', 'flex', 'important');
		el.style.setProperty('visibility', 'visible', 'important');
		el.style.setProperty('opacity', '1', 'important');
		el.style.setProperty('pointer-events', 'none', 'important');
		const standalone = container.querySelector(
			'.kravling-nomineret-badge:not(.kravling-nomineret-badge--inline)'
		);
		if (standalone) {
			standalone.style.setProperty('display', 'none', 'important');
			standalone.style.setProperty('visibility', 'hidden', 'important');
			standalone.style.setProperty('opacity', '0', 'important');
		}
		const line = container.querySelector('.repop-kravling-line');
		if (line) {
			line.style.setProperty('display', 'none', 'important');
			line.style.setProperty('visibility', 'hidden', 'important');
			line.style.setProperty('opacity', '0', 'important');
		}
	} catch (_) {}
}

/** Telefon landskab: Kravling 2024 inde i KØ-BAJER-cirklen (ikke fritstående under). */
function mskEnsureKobajerPhoneLandscapeInlineBadge() {
	try {
		if (mskIsProjectsTabletLandscapeViewport()) return;
		if (!mskIsProjectsPhoneLandscapeViewport() && !mskIsProjectsShortLandscapeViewport()) return;
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		const kob = container.querySelector('a[href*="kobajer"], .project-node[href*="kobajer"]');
		if (!kob) return;
		try {
			/* Absolute + flex: titel/Kravling stables i noden uden at flytte ellipse-top */
			kob.style.setProperty('position', 'absolute', 'important');
			kob.style.setProperty('display', 'flex', 'important');
			kob.style.setProperty('flex-direction', 'column', 'important');
			kob.style.setProperty('align-items', 'center', 'important');
			kob.style.setProperty('justify-content', 'center', 'important');
		} catch (_) {}
		let el = kob.querySelector('.kobajer-kravling-2024-badge--inline');
		if (!el) {
			el = document.createElement('div');
			el.className = 'kobajer-kravling-2024-badge kobajer-kravling-2024-badge--inline';
			el.setAttribute('aria-hidden', 'true');
			el.innerHTML = `
				<div class="kobajer-kravling-2024-text">
					<div class="kravling-line1">KRAVLINGPRISEN</div>
					<div class="kravling-line2">NOMINERET</div>
					<div class="kravling-line3">2024</div>
				</div>
			`;
			kob.appendChild(el);
		}
		el.style.setProperty('display', 'flex', 'important');
		el.style.setProperty('visibility', 'visible', 'important');
		el.style.setProperty('opacity', '1', 'important');
		el.style.setProperty('pointer-events', 'none', 'important');
		const standalone = container.querySelector(
			'.kobajer-kravling-2024-badge:not(.kobajer-kravling-2024-badge--inline)'
		);
		if (standalone) {
			standalone.style.setProperty('display', 'none', 'important');
			standalone.style.setProperty('visibility', 'hidden', 'important');
			standalone.style.setProperty('opacity', '0', 'important');
		}
		const arrow = container.querySelector('.kobajer-arrow');
		if (arrow) {
			arrow.style.setProperty('display', 'none', 'important');
			arrow.style.setProperty('visibility', 'hidden', 'important');
			arrow.style.setProperty('opacity', '0', 'important');
		}
	} catch (_) {}
}

/** Telefon landskab: D&AD inde i TWISTER-cirklen (som portræt / ældre builds). */
function mskEnsureDandDPhoneLandscapeInlineBadge() {
	try {
		if (mskIsProjectsTabletLandscapeViewport()) return;
		if (!mskIsProjectsPhoneLandscapeViewport() && !mskIsProjectsShortLandscapeViewport()) return;
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		const tw = container.querySelector('a[href*="twister"], .project-node[href*="twister"]');
		if (!tw) return;
		try {
			/* Absolute + flex — relative blandt absolute-søskende skubber Twister op under hjernen */
			tw.style.setProperty('position', 'absolute', 'important');
			tw.style.setProperty('display', 'flex', 'important');
			tw.style.setProperty('flex-direction', 'column', 'important');
			tw.style.setProperty('align-items', 'center', 'important');
			tw.style.setProperty('justify-content', 'center', 'important');
		} catch (_) {}
		let el = tw.querySelector('.dandd-badge--inline');
		if (!el) {
			el = document.createElement('div');
			el.className = 'dandd-badge dandd-badge--inline';
			el.setAttribute('aria-hidden', 'true');
			const logo = document.createElement('img');
			logo.className = 'dandd-logo';
			logo.alt = 'D&AD';
			logo.src = 'assets/D&AD LOGO.webp';
			logo.onerror = () => {
				logo.onerror = null;
				logo.src = 'assets/D&AD logo.webp';
			};
			const winner = document.createElement('img');
			winner.className = 'dandd-winner';
			winner.alt = 'D&AD VINDER';
			winner.src = 'assets/D&AD VINDER.webp';
			el.appendChild(logo);
			el.appendChild(winner);
			tw.appendChild(el);
		}
		el.style.setProperty('display', 'flex', 'important');
		el.style.setProperty('visibility', 'visible', 'important');
		el.style.setProperty('opacity', '1', 'important');
		el.style.setProperty('pointer-events', 'none', 'important');
		const standalone = container.querySelector('.dandd-badge:not(.dandd-badge--inline)');
		if (standalone) {
			standalone.style.setProperty('display', 'none', 'important');
			standalone.style.setProperty('visibility', 'hidden', 'important');
			standalone.style.setProperty('opacity', '0', 'important');
		}
		const line = container.querySelector('.twister-dandd-line');
		if (line) {
			line.style.setProperty('display', 'none', 'important');
			line.style.setProperty('visibility', 'hidden', 'important');
			line.style.setProperty('opacity', '0', 'important');
		}
	} catch (_) {}
}

/** Projekter desktop: “Under ombygning” + pil lige under BRAINFARTS-cirklen (følger SVG-ring efter layout). */
function positionBrainfartsBuildNote() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		const build = document.querySelector('.brainfarts-build');
		if (!build) return;
		const w = mskProjectsLayoutViewportBox().w || 0;
		const tabletLs = !!mskIsProjectsTabletLandscapeViewport();
		const phoneLs = !!mskIsProjectsPhoneLandscapeViewport();
		if (w < 1025 && !tabletLs && !phoneLs) {
			build.style.removeProperty('left');
			build.style.removeProperty('top');
			build.style.removeProperty('right');
			build.style.removeProperty('bottom');
			build.style.removeProperty('transform');
			return;
		}
		if (mskIsProjectsShortLandscapeViewport() && !tabletLs && !phoneLs) {
			build.style.removeProperty('left');
			build.style.removeProperty('top');
			build.style.removeProperty('right');
			build.style.removeProperty('bottom');
			build.style.removeProperty('transform');
			return;
		}
		const container = document.querySelector('.brainstorm-container');
		if (!container) return;
		const frameEl = document.querySelector('.connecting-lines image.brainfarts-image');
		const bfNode = document.querySelector('a[href*="brainfarts"]');
		const cRect = container.getBoundingClientRect();
		let ringRect = frameEl ? frameEl.getBoundingClientRect() : null;
		if (!ringRect || ringRect.width < 2) {
			if (!bfNode) return;
			ringRect = bfNode.getBoundingClientRect();
		}
		/* Telefon LS: container er scale()'et — skærm-delta → lokal left/top (ellers overlapper skiltet ringen) */
		let fit = 1;
		try {
			const v = parseFloat(getComputedStyle(container).getPropertyValue('--projectsLandscapeFit') || '');
			if (Number.isFinite(v) && v >= 0.25 && v <= 1) fit = v;
		} catch (_) {}
		const toLocal = (screenDelta) => (phoneLs ? screenDelta / fit : screenDelta);
		const cx = toLocal(ringRect.left + ringRect.width / 2 - cRect.left);
		const leftNudgePx = tabletLs ? 78 : phoneLs ? 8 : 48;
		let leftPx = cx - leftNudgePx;
		/* Desktop/tablet: op under ringen. Telefon LS: under ringen, ind mod midten. */
		let topPx = phoneLs
			? toLocal(ringRect.bottom - cRect.top) + 2
			: ringRect.bottom - cRect.top - (tabletLs ? 96 : 70);
		/* Phone LS: trekant er inline i Brainfarts-cirklen — skjul fritstående skilt */
		if (phoneLs || mskIsProjectsShortLandscapeViewport()) {
			build.style.setProperty('display', 'none', 'important');
			build.style.setProperty('visibility', 'hidden', 'important');
			build.style.setProperty('opacity', '0', 'important');
			return;
		}
		build.style.setProperty('left', `${Math.round(leftPx)}px`, 'important');
		build.style.setProperty('top', `${Math.round(topPx)}px`, 'important');
		build.style.setProperty('right', 'auto', 'important');
		build.style.setProperty('bottom', 'auto', 'important');
		build.style.setProperty('transform', 'translateX(-50%)', 'important');
	} catch (_) {}
}

/** iOS home indicator m.m. — portrait mindmap: trækker “bund” op så nederste knapper ikke sidder i safe area. */
function mskSafeAreaInsetBottomPx() {
	try {
		const t = document.createElement('div');
		t.style.cssText =
			'position:fixed;visibility:hidden;left:0;bottom:0;width:0;height:0;margin:0;border:0;padding:0;padding-bottom:env(safe-area-inset-bottom,0px);';
		document.body.appendChild(t);
		const v = parseFloat(getComputedStyle(t).paddingBottom) || 0;
		t.remove();
		return Math.round(v);
	} catch {
		return 0;
	}
}

/** Projekter mindmap: fjern fokus efter tap/pointerup — WebKit (Safari/iPad) viser ellers blå ramme på <a> trods CSS. */
function mskBindProjectsMindmapLinkBlurAfterTap() {
	try {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		if (document.documentElement.dataset.mskProjectsMindmapLinkBlurBound === '1') return;
		const stage = document.querySelector('.brainstorm-container');
		if (!stage) return;
		document.documentElement.dataset.mskProjectsMindmapLinkBlurBound = '1';
		const scheduleBlur = () => {
			try {
				window.requestAnimationFrame(() => {
					try {
						window.requestAnimationFrame(() => {
							try {
								const a = document.activeElement;
								if (a && typeof a.matches === 'function' && a.matches('a.project-node') && stage.contains(a)) {
									a.blur();
								}
							} catch (_) {}
						});
					} catch (_) {}
				});
			} catch (_) {}
		};
		stage.addEventListener('pointerup', scheduleBlur, { capture: true, passive: true });
		stage.addEventListener('touchend', scheduleBlur, { capture: true, passive: true });
	} catch (_) {}
}

/**
 * Vandrette papirlinjer — DOM-lag med CSS repeating-linear-gradient (ikke canvas-bitmap).
 * Skalerer med side-zoom/pinch uden at tynde streger forsvinder ved subpixel/rasterisering.
 */
function mskSketchbookPaperLinesDraw() {
	try {
		if (!document.body) return;
		if (!document.body.classList.contains('sketchbook-theme')) {
			const oldCanvas = document.getElementById('msk-sketch-paper-lines');
			if (oldCanvas) oldCanvas.remove();
			const oldLayer = document.getElementById('msk-paper-lines-layer');
			if (oldLayer) oldLayer.remove();
			return;
		}
		const oldCanvas = document.getElementById('msk-sketch-paper-lines');
		if (oldCanvas) oldCanvas.remove();
		let layer = document.getElementById('msk-paper-lines-layer');
		if (!layer) {
			layer = document.createElement('div');
			layer.id = 'msk-paper-lines-layer';
			layer.className = 'msk-paper-lines-layer';
			layer.setAttribute('aria-hidden', 'true');
			const left = document.createElement('div');
			left.className = 'msk-paper-lines-layer__half msk-paper-lines-layer__half--left';
			const right = document.createElement('div');
			right.className = 'msk-paper-lines-layer__half msk-paper-lines-layer__half--right';
			layer.appendChild(left);
			layer.appendChild(right);
			document.body.insertBefore(layer, document.body.firstChild);
		}
	} catch (_) {}
}

(function syncMobileVhFromVisualViewport() {
	let raf = null;
	/** Undgå at gentagne visualViewport-resize (pinch-zoom) spammer style-opdateringer — kan udløse Safari WebContent-nedbrud på sketchbook-sider. */
	let vvResizeDebounce = null;
	let lastVhPx = -1;
	let lastVwPx = -1;
	let lastSketchPaperMinHPx = -1;
	function apply() {
		if (raf) cancelAnimationFrame(raf);
		raf = requestAnimationFrame(() => {
			raf = null;
			try {
				/* iPad landskab er typisk >1024px bred — inkl. touch-tablet 641–1366 så --vh/--vw ikke “falder fra” ved rotation */
				const narrowViewport =
					window.matchMedia && window.matchMedia('(max-width: 1024px)').matches;
				const narrowTouchTablet =
					window.matchMedia &&
					window.matchMedia('(min-width: 641px) and (max-width: 1366px)').matches &&
					window.matchMedia('(hover: none) and (pointer: coarse)').matches;
				const narrow = !!(narrowViewport || narrowTouchTablet);
				const sketch =
					document.body && document.body.classList && document.body.classList.contains('sketchbook-theme');
				const projectsPage =
					document.body && document.body.classList && document.body.classList.contains('projects-page');
				if (!narrow && !sketch) {
					document.documentElement.style.removeProperty('--vh');
					document.documentElement.style.removeProperty('--vw');
					document.documentElement.style.removeProperty('--sketchPaperMinH');
					lastVhPx = -1;
					lastVwPx = -1;
					lastSketchPaperMinHPx = -1;
					mskSketchbookPaperLinesDraw();
					return;
				}
				const repopPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('repop-page');
				const ungeModUvPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('unge-mod-uv-page');
				const naturligPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('naturlig-page');
				const durexPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('durex-page');
				const twisterPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('twister-page');
				const kobajerPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('kobajer-page');
				const byensLandhandelPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('byens-landhandel-page');
				const contactSketchbookPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('contact-sketchbook-page');
				const aboutSketchbookPage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('about-sketchbook-page');
				const aiUniversePage =
					document.body &&
					document.body.classList &&
					document.body.classList.contains('ai-universe-page');
				/*
				 * Repop: tidligere kun window.inner* — i mobil-landskab (og nogle WebKit/DevTools-tilstande) kan innerWidth/innerHeight give vanvittige tal (fx ~9 og ~4 px) → --vh/--vw kollapser og “hvid kasse”/overlay-følelse.
				 * Repop + Unge mod UV + Naturli' + Durex + … + AI Universe: layout-viewport (client*) — stabil.
				 * Projekter+sketch: layout-viewport. Øvrige: mskSanitizedViewportSize.
				 */
				let w;
				let h;
				if (repopPage || ungeModUvPage) {
					const b = mskProjectsLayoutViewportBox();
					w = b.w;
					h = b.h;
				} else if (durexPage || kobajerPage) {
					/*
					 * Layout-viewport (client*), ikke visualViewport: ved pinch-zoom krymper VV → --vh/--vw blev mikroskopiske
					 * og Durex/Kø-Bajer `min-height: var(--vh)` kollapsede (format skiftede). RDM-fallbacks nedenfor bibeholdes.
					 */
					const b = mskProjectsLayoutViewportBox();
					w = b.w;
					h = b.h;
				} else if (
					naturligPage ||
					twisterPage ||
					byensLandhandelPage ||
					contactSketchbookPage ||
					aboutSketchbookPage ||
					aiUniversePage
				) {
					const b = mskProjectsLayoutViewportBox();
					w = b.w;
					h = b.h;
				} else if (projectsPage && sketch) {
					const b = mskProjectsLayoutViewportBox();
					w = b.w;
					h = b.h;
				} else {
					const b = mskSanitizedViewportSize();
					w = b.w;
					h = b.h;
				}
				const iwClamp = Math.round(Math.max(1, window.innerWidth || 0));
				const ihClamp = Math.round(Math.max(1, window.innerHeight || 0));
				if (ihClamp > 200 && h < 120) h = ihClamp;
				if (iwClamp > 200 && w < 120) w = iwClamp;
				/* Sidste udvej hvis w/h stadig er urimelige (landskab-bugs, split-second frames) */
				if (w < 80 || h < 80) {
					const fb = mskProjectsLayoutViewportBox();
					if (fb.w >= 80 && fb.h >= 80) {
						w = fb.w;
						h = fb.h;
					}
				}
				let rh = Math.round(Math.max(0, h));
				let rw = Math.round(Math.max(0, w));
				const lb = mskProjectsLayoutViewportBox();
				/*
				 * Brug største plausible kant — RDM/DevTools kan levere ét tal forkert (fx h≈10 mens innerHeight≈1024),
				 * hvilket gav --vh på få px og knækkede layout + lightbox.
				 */
				if (ihClamp >= 200) {
					rh = Math.round(Math.max(rh, ihClamp, lb.h));
				}
				if (iwClamp >= 200) {
					rw = Math.round(Math.max(rw, iwClamp, lb.w));
				}
				if (rh < 80 && lb.h >= 80) rh = lb.h;
				if (rw < 80 && lb.w >= 80) rw = lb.w;
				/*
				 * RDM / visualViewport-flip: rh kan ende som ~1vh i px (fx 13–14 ved 1366 højde) trods ihClamp.
				 * Uden dette sættes --vh forkert og alt der bruger var(--vh) + lysboks-fallback (vh) opfører sig inkonsistent.
				 */
				if (ihClamp >= 320 && rh > 0 && rh < 120) {
					rh = Math.round(Math.max(rh, ihClamp, lb.h));
				}
				if (iwClamp >= 320 && rw > 0 && rw < 120) {
					rw = Math.round(Math.max(rw, iwClamp, lb.w));
				}
				if (ihClamp >= 320 && rh < ihClamp * 0.22) {
					rh = Math.round(Math.max(rh, ihClamp, lb.h));
				}
				if (iwClamp >= 320 && rw < iwClamp * 0.22) {
					rw = Math.round(Math.max(rw, iwClamp, lb.w));
				}
				/*
				 * Kontakt/Om mig iPad landskab (1024–1366): inner* er ofte korrekt mens client* er ~10px i DevTools.
				 * CSS på kontakt bruger 100dvh direkte, men fjern også en ødelagt inline --vh/--vw.
				 */
				if (sketch && (contactSketchbookPage || aboutSketchbookPage) && ihClamp >= 320) {
					rh = Math.round(Math.max(rh, ihClamp, lb.h));
					rw = Math.round(Math.max(rw, iwClamp, lb.w));
				}
				const sketchTabletLandscape =
					sketch &&
					(contactSketchbookPage || aboutSketchbookPage) &&
					window.matchMedia &&
					window.matchMedia('(min-width: 1024px) and (max-width: 1366px)').matches &&
					((window.matchMedia('(orientation: landscape)').matches ||
						window.matchMedia('(min-aspect-ratio: 1/1)').matches));
				const applyVhVwPx = narrow || sketchTabletLandscape;
				/* Aldrig skriv mikroskopisk --vh (fx 10.24px) — ødelægger var(--vh) på andre sider */
				const vhPxOk = rh >= 200 && rw >= 200;
				/*
				 * Kontakt: ALDRIG inline --vh/--vw. DevTools kan sætte ~10px (viewport/100) → scroll.
				 * Landskab låses via CSS + html.msk-contact-ipad-landscape-no-scroll.
				 */
				if (contactSketchbookPage) {
					document.documentElement.style.removeProperty('--vh');
					document.documentElement.style.removeProperty('--vw');
					lastVhPx = -1;
					lastVwPx = -1;
				} else if (projectsPage && sketch && mskIsProjectsTabletLandscapeViewport()) {
					/* Projekter iPad landskab: brug 100dvh i CSS — undgå ødelagt inline --vh ved dimension-swap */
					document.documentElement.style.removeProperty('--vh');
					document.documentElement.style.removeProperty('--vw');
					lastVhPx = -1;
					lastVwPx = -1;
				} else if (applyVhVwPx) {
					if (!vhPxOk) {
						document.documentElement.style.removeProperty('--vh');
						document.documentElement.style.removeProperty('--vw');
						lastVhPx = -1;
						lastVwPx = -1;
					} else {
						if (rh !== lastVhPx) {
							document.documentElement.style.setProperty('--vh', rh + 'px');
							lastVhPx = rh;
						}
						if (rw !== lastVwPx) {
							document.documentElement.style.setProperty('--vw', rw + 'px');
							lastVwPx = rw;
						}
					}
				} else {
					document.documentElement.style.removeProperty('--vh');
					document.documentElement.style.removeProperty('--vw');
					lastVhPx = -1;
					lastVwPx = -1;
				}
				const contactIpadLandscape =
					contactSketchbookPage &&
					window.matchMedia &&
					window.matchMedia('(min-width: 1024px) and (max-width: 1366px)').matches &&
					(window.matchMedia('(orientation: landscape)').matches ||
						window.matchMedia('(min-aspect-ratio: 1/1)').matches);
				const contactIpadPortrait =
					contactSketchbookPage &&
					window.matchMedia &&
					window.matchMedia('(min-width: 641px) and (max-width: 1366px)').matches &&
					window.matchMedia('(orientation: portrait)').matches &&
					!contactIpadLandscape;
				const projectsIpadLandscape =
					projectsPage &&
					sketch &&
					window.matchMedia &&
					window.matchMedia('(min-width: 1024px) and (max-width: 1366px)').matches &&
					(window.matchMedia('(orientation: landscape)').matches ||
						window.matchMedia('(min-aspect-ratio: 1/1)').matches);
				try {
					document.documentElement.classList.toggle(
						'msk-contact-ipad-landscape-no-scroll',
						!!contactIpadLandscape
					);
					document.documentElement.classList.toggle(
						'msk-contact-ipad-portrait-no-scroll',
						!!contactIpadPortrait
					);
					mskApplyProjectsIpadLandscapeDocumentMode();
				} catch (_) {}
				/* Papir (::before) skal følge synlig højde ved pinch-zoom — ellers klippes/kollapser linjer */
				if (sketch && contactSketchbookPage) {
					const paperH = Math.round(
						Math.max(
							200,
							window.innerHeight || 0,
							mskProjectsLayoutViewportBox().h
						)
					);
					if (paperH !== lastSketchPaperMinHPx) {
						document.documentElement.style.setProperty('--sketchPaperMinH', paperH + 'px');
						lastSketchPaperMinHPx = paperH;
					}
				} else if (sketch && projectsPage) {
					const pendingOrient = document.documentElement.classList.contains(
						'msk-projects-phone-orient-pending'
					);
					const phoneOrient =
						document.documentElement.classList.contains('msk-projects-phone-portrait') ||
						document.documentElement.classList.contains('msk-projects-phone-landscape');
					if (pendingOrient) {
						/* Frys papir-CSS-vars under rotation — ellers hopper notesbog-stregerne. */
					} else if (phoneOrient) {
						try {
							mskEnsurePhonePaperLineNudge();
						} catch (_) {}
						/* Phone: papircover er --mskPaperCover; hold --sketchPaperMinH på max-side (ingen shrink). */
						const paperH = Math.round(
							Math.max(
								200,
								window.innerWidth || 0,
								window.innerHeight || 0,
								lastSketchPaperMinHPx || 0
							)
						);
						if (paperH !== lastSketchPaperMinHPx) {
							document.documentElement.style.setProperty('--sketchPaperMinH', paperH + 'px');
							lastSketchPaperMinHPx = paperH;
						}
					} else {
						/* Desktop/tablet: papirhøjde = synlig viewport */
						const paperH = Math.round(Math.max(200, window.innerHeight || 0));
						if (paperH !== lastSketchPaperMinHPx) {
							document.documentElement.style.setProperty('--sketchPaperMinH', paperH + 'px');
							lastSketchPaperMinHPx = paperH;
						}
					}
				} else if (sketch && rh >= 80) {
					if (rh !== lastSketchPaperMinHPx) {
						document.documentElement.style.setProperty('--sketchPaperMinH', rh + 'px');
						lastSketchPaperMinHPx = rh;
					}
				} else {
					document.documentElement.style.removeProperty('--sketchPaperMinH');
					lastSketchPaperMinHPx = -1;
				}
						/* p858: altid opret/behold papir-lag — også under orient-pending.
				 * (p856 defer + pending skip lod ::before-papir uden streger efter reveal.) */
				mskSketchbookPaperLinesDraw();
				try {
					if (
						document.body &&
						document.body.classList.contains('projects-page') &&
						(document.documentElement.classList.contains('msk-projects-phone-portrait') ||
							document.documentElement.classList.contains('msk-projects-phone-landscape') ||
							document.documentElement.classList.contains('msk-projects-phone-orient-pending'))
					) {
						mskEnsureProjectsPaperLinesAfterOrient();
					}
				} catch (_) {}
			} catch {}
		});
	}
	apply();
	try {
		document.addEventListener('DOMContentLoaded', apply);
	} catch {}
	window.addEventListener('resize', apply);
	window.addEventListener('orientationchange', apply);
	document.addEventListener('visibilitychange', () => {
		try {
			if (document.visibilityState === 'visible') apply();
		} catch {}
	});
	window.addEventListener('pageshow', (ev) => {
		try {
			if (ev && ev.persisted) apply();
		} catch {}
	});
	if (window.visualViewport) {
		window.visualViewport.addEventListener('resize', () => {
			try {
				const b = document.body;
				const sk = b && b.classList && b.classList.contains('sketchbook-theme');
				const proj = b && b.classList && b.classList.contains('projects-page');
				const repop = b && b.classList && b.classList.contains('repop-page');
				/* Om mig / Kontakt / Repop: debounce VV så WebKit/Chrome ikke spammer layout ved pinch og DevTools-emulering */
				if ((sk && !proj) || repop) {
					if (vvResizeDebounce) clearTimeout(vvResizeDebounce);
					vvResizeDebounce = setTimeout(() => {
						vvResizeDebounce = null;
						apply();
					}, 160);
					return;
				}
			} catch (_) {}
			apply();
		});
		/* Ikke scroll: ellers redraw’es papir hver gang man pan’er ved zoom → linjer “lever” */
	}
	/* Virtual keyboard changes visible height (especially Android Chrome) */
	try {
		document.addEventListener(
			'focusin',
			(e) => {
				try {
					const t = e && e.target;
					if (!t || !t.tagName) return;
					const tag = String(t.tagName).toLowerCase();
					if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
					apply();
				} catch {}
			},
			true
		);
	} catch {}
})();

/* Kø-Bajer: WebKit kan efter rotation lade 2+1-grids “stable” visuelt oven på hinanden — nulstil kompositor-lag */
(function mskKobajerGridRelayoutAfterRotation() {
	function kick() {
		try {
			if (!document.body || !document.body.classList.contains('kobajer-page')) return;
			document.querySelectorAll('.kobajer-info-boxes, .kobajer-steps').forEach((el) => {
				el.style.transform = 'translateZ(0)';
				void el.offsetHeight;
				el.style.removeProperty('transform');
			});
		} catch (_) {}
	}
	function schedule() {
		kick();
		requestAnimationFrame(kick);
		setTimeout(kick, 100);
		setTimeout(kick, 350);
	}
	window.addEventListener('orientationchange', schedule);
	let resizeT = null;
	window.addEventListener('resize', () => {
		try {
			if (!document.body || !document.body.classList.contains('kobajer-page')) return;
		} catch {
			return;
		}
		if (resizeT) clearTimeout(resizeT);
		resizeT = setTimeout(() => {
			resizeT = null;
			schedule();
		}, 80);
	});
})();

/**
 * Site-standard play-knap på alle indlejrede <video> (halvgennemsigtig cirkel + clip-path-pil i CSS).
 * Forælderen til <video> får .video-play-frame; undlad at lægge eget overlay i HTML.
 *
 * Undtagelser: sæt data-no-play-overlay på <video>, eller læg den i .durex-kampagnevideo-wrap.
 * Kalds idempotent (spring over hvis .video-play-btn allerede findes).
 */
function mskInitNativeVideoPlayOverlays() {
	try {
		document.querySelectorAll('video').forEach((vid) => {
			if (vid.hasAttribute('data-no-play-overlay')) return;
			if (vid.closest('.durex-kampagnevideo-wrap')) return;
			const frame = vid.parentElement;
			if (!frame || frame.classList.contains('video-lazy')) return;
			if (frame.querySelector('.video-play-btn')) return;

			frame.classList.add('video-play-frame');
			try {
				const pos = window.getComputedStyle(frame).position;
				if (pos === 'static') frame.style.position = 'relative';
			} catch {}

			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'video-play-btn';
			btn.setAttribute('aria-label', 'Afspil video');
			/* Pil tegnes med CSS ::after (clip-path) — SVG i knap er upålidelig i WebKit */
			frame.appendChild(btn);

			function sync() {
				frame.classList.toggle('is-playing', !vid.paused);
			}
			vid.addEventListener('play', sync);
			vid.addEventListener('pause', sync);
			btn.addEventListener('click', function () {
				try {
					vid.play();
				} catch {}
			});
			sync();
		});
	} catch {}
}

/**
 * Transition-iframes (preview=1) og indlejret projects må ikke køre book-overlay init (rekursive iframes).
 */
function mskSkipNestedProjectsBookInits() {
	try {
		if (document.documentElement.classList.contains('transition-preview')) return true;
		const qs = new URLSearchParams(window.location.search || '');
		if (qs.has('preview')) return true;
		const p = (window.location.pathname || '').toLowerCase();
		const isProjects = p.endsWith('/projects.html') || p.endsWith('projects.html');
		if (isProjects && window.self !== window.top) return true;
	} catch (_) {}
	return false;
}

/** Notesbog-animation til Projekter kun fra forsiden (`index.html` har `home-notebook-page`; case-sider har ikke). */
function mskIsHomeIndexPage() {
	try {
		return !!(document.body && document.body.classList && document.body.classList.contains('home-notebook-page'));
	} catch (_) {}
	return false;
}

/** Undertryk gentagne programmatic navigationer fra mobil-menu (pointerup + click, el. dobbelt touch). */
let __mskMenuNavGateMs = 0;

/** Efter page-turn drag: syntetisk click kan ramme nav-links og udløse dobbelt-navigation (især Safari/Chrome på mobil). */
let __mskPageTurnGhostClickGuardUntil = 0;
function mskArmPageTurnGhostClickGuard(ms) {
	try {
		const m = Math.max(380, Math.min(1200, Number(ms) || 520));
		__mskPageTurnGhostClickGuardUntil = Math.max(__mskPageTurnGhostClickGuardUntil, Date.now() + m);
	} catch {}
}

/**
 * Safari/Chrome BFCache: ved tilbage-swipe kan JS-tilstand + overlays fra page-turn efterlades —
 * ghost-click guard blokerer alle interne links, eller body overflow/transition-DOM blokerer visning.
 */
function mskRecoverAfterHistoryRestore() {
	try {
		__mskPageTurnGhostClickGuardUntil = 0;
		__mskMenuNavGateMs = 0;
	} catch (_) {}
	try {
		const b = document.body;
		if (b) {
			b.style.overflow = '';
			const transient = [
				'projects-about-flip-active',
				'projects-about-dragging',
				'projects-contact-flip-active',
				'projects-contact-flipping',
				'projects-contact-double-active',
				'about-projects-flip-active',
				'about-projects-flipping',
				'about-projects-dragging',
				'about-contact-flip-active',
				'about-contact-flipping',
				'about-contact-dragging',
				'contact-about-flip-active',
				'contact-about-flipping',
				'contact-about-dragging',
				'contact-projects-flip-active',
				'cp-flipping',
				'home-opening-projects',
				'home-opening-layout',
				'home-opened-projects',
				'home-shift-projects',
				'home-reveal-projects',
				'projects-transition-active',
			];
			transient.forEach((c) => {
				try {
					b.classList.remove(c);
				} catch (_) {}
			});
		}
	} catch (_) {}
	try {
		document.body && document.body.classList.remove('about-biocv-dragging');
	} catch (_) {}
	try {
		document
			.querySelectorAll(
				[
					'.projects-about-transition',
					'.projects-contact-transition',
					'.projects-contact-double-transition',
					'.about-projects-transition',
					'.about-contact-transition',
					'.contact-about-transition',
					'.contact-projects-transition',
					'.projects-transition',
					'.about-biocv-transition',
				].join(',')
			)
			.forEach((el) => {
				try {
					mskNukeTransitionTree(el);
				} catch (_) {
					try { el.remove(); } catch (_) {}
				}
			});
	} catch (_) {}
	try {
		if (document.body && document.body.classList.contains('projects-page')) {
			document.documentElement.classList.remove('msk-mindmap-booting');
			document.documentElement.classList.add('msk-projects-mindmap-painted');
			document.documentElement.dataset.mskMindmapRevealed = '1';
			if (typeof window.__mskProjectsMindmapInitFn === 'function') {
				window.setTimeout(window.__mskProjectsMindmapInitFn, 0);
			}
		}
	} catch (_) {}
}

window.addEventListener(
	'pageshow',
	function (e) {
		try {
			if (e && e.persisted) mskRecoverAfterHistoryRestore();
			else if (document.body && document.body.classList.contains('projects-page')) {
				document.documentElement.classList.remove('msk-mindmap-booting');
				document.documentElement.classList.add('msk-projects-mindmap-painted');
				document.documentElement.dataset.mskMindmapRevealed = '1';
			}
		} catch (_) {}
	},
	false
);

// Simple JavaScript for any interactive functionality
// p856: deferred script inject (index/about/contact) often loads AFTER DOMContentLoaded —
// must still boot, otherwise MENU + flips never bind.
(function mskBindMainDomBoot() {
function mskMainDomBoot() {
	// If a page is loaded inside a transition iframe, render "clean" (no navbar),
	// but keep the page's OWN paper design so it matches exactly.
	(function applyTransitionPreviewMode() {
		try {
			const params = new URLSearchParams(window.location.search || '');
			if (!params.has('preview')) return;
			document.documentElement.classList.add('transition-preview');
		} catch {
			// ignore
		}
	})();

	// Første capture-handler: bloker interne link-klik mens et page-turn drag lige har committet (ghost click).
	try {
		document.addEventListener(
			'click',
			(e) => {
				try {
					if (typeof __mskPageTurnGhostClickGuardUntil !== 'number' || Date.now() >= __mskPageTurnGhostClickGuardUntil) return;
					const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
					if (!a) return;
					const hrefRaw = (a.getAttribute('href') || '').trim();
					if (!hrefRaw || hrefRaw.startsWith('#')) return;
					if (/^https?:\/\//i.test(hrefRaw)) return;
					if (e.button !== 0) return;
					e.preventDefault();
					try {
						e.stopImmediatePropagation();
					} catch {}
				} catch {}
			},
			true
		);
	} catch {}

	// Add smooth scrolling for anchor links
	document.querySelectorAll('a[href^="#"]').forEach(anchor => {
		anchor.addEventListener('click', function (e) {
			e.preventDefault();
			const target = document.querySelector(this.getAttribute('href'));
			if (target) {
				target.scrollIntoView({
					behavior: 'smooth'
				});
			}
		});
	});











	// Initialize lazy YouTube players
	(function initLazyVideos() {
		const lazyContainers = document.querySelectorAll('.video-lazy');
		lazyContainers.forEach((container) => {
			container.addEventListener('click', function () {
				const videoId = container.getAttribute('data-video-id');
				if (!videoId) return;
				const iframe = document.createElement('iframe');
				iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`;
				iframe.title = 'Twister Video';
				iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
				iframe.allowFullscreen = true;
				iframe.referrerPolicy = 'strict-origin-when-cross-origin';
				iframe.style.position = 'absolute';
				iframe.style.inset = '0';
				iframe.style.width = '100%';
				iframe.style.height = '100%';
				iframe.style.border = '0';
				container.innerHTML = '';
				container.appendChild(iframe);
			});
		});
	})();

	mskInitNativeVideoPlayOverlays();



	// Hover, no click: a corner lifts only when the pointer is in that corner,
	// and the tip stays under the cursor. Leaving lays the sheet flat.
	// The page turns only on a click-drag.
	(function initCornerFoldHoverHints() {
		try {
			/* Telefon: ingen hover-fold / kant-peel — skip DOM + pointermove storm. */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
			if (document.querySelector('.corner-fold-hints')) return;
			const layer = document.createElement('div');
			layer.className = 'corner-fold-hints';
			layer.setAttribute('aria-hidden', 'true');
			layer.innerHTML = `
				<div class="corner-fold-hint corner-fold-hint--br" aria-hidden="true"></div>
				<div class="corner-fold-hint corner-fold-hint--bl" aria-hidden="true"></div>
				<div class="corner-fold-hint corner-fold-hint--tr" aria-hidden="true"></div>
				<div class="corner-fold-hint corner-fold-hint--tl" aria-hidden="true"></div>
			`;
			document.body.appendChild(layer);
		} catch {}
		try {
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
		} catch (_) {}

		const snaps = { left: null, right: null };

		function pageIsTurning() {
			try {
				const c = document.body.className || '';
				return c.indexOf('dragging') !== -1 || c.indexOf('flip-active') !== -1 || c.indexOf('flipping') !== -1;
			} catch { return false; }
		}
		function corners() {
			const w = Math.round(window.innerWidth || 0);
			const h = Math.round(window.innerHeight || 0);
			let top = 56;
			try {
				const raw = getComputedStyle(document.documentElement).getPropertyValue('--navBarTotal');
				const n = parseFloat(raw);
				if (n > 20) top = n;
			} catch {}
			const list = [];
			const push = (id, x, y) => list.push({ id: id, x: x, y: y });
			if (document.querySelector('.page-turn-handle--right')) {
				push('br', w, h);
				push('tr', w, top);
				document.querySelectorAll('.page-turn-handle--right').forEach((el) => {
					const r = el.getBoundingClientRect();
					if (r.width < 2) return;
					push('br', r.right, r.bottom);
					push('tr', r.right, r.top);
				});
			}
			if (document.querySelector('.page-turn-handle--left')) {
				push('bl', 0, h);
				push('tl', 0, top);
				document.querySelectorAll('.page-turn-handle--left').forEach((el) => {
					const r = el.getBoundingClientRect();
					if (r.width < 2) return;
					push('bl', r.left, r.bottom);
					push('tl', r.left, r.top);
				});
			}
			return list;
		}
		function sideOf(cornerId) {
			return (cornerId === 'br' || cornerId === 'tr' || cornerId === 'mr') ? 'right' : 'left';
		}
		function edgeGrabY(dim, y) {
			const sy = Math.max(0, Math.min(dim.H, y - dim.box.top));
			return sy >= dim.H * 0.5 ? dim.H : 0;
		}
		function sideGrabY(dim, y) {
			return Math.max(0, Math.min(dim.H, y - dim.box.top));
		}
		// Mid-edge lift stops just before the red margin. Corners are unchanged.
		function sideRedLimit(box, sign) {
			const gap = 6;
			const fallback = 52;
			try {
				const el = document.querySelector(sign < 0 ? '.right-margin' : '.left-margin');
				if (!el) return fallback;
				const r = el.getBoundingClientRect();
				if (r.width < 0.5 || r.height < 8) return fallback;
				const dist = sign < 0 ? (box.right - r.right) : (r.left - box.left);
				if (!(dist > 16)) return fallback;
				return Math.max(18, dist - gap);
			} catch (e) {
				return fallback;
			}
		}
		function snapTarget(cornerId) {
			let file = '';
			try { file = ((location.pathname || '').split('/').pop() || '').toLowerCase(); } catch {}
			const right = sideOf(cornerId) === 'right';
			const top = cornerId === 'tr' || cornerId === 'tl';
			if (file === 'projects.html' && right) return { sel: '.projects-about-turn__flip', sign: -1, top: top };
			if (file === 'about.html' && right) return { sel: '.about-contact-turn__flip', sign: -1, top: top };
			if (file === 'about.html' && !right) return { sel: '.about-projects-turn__flip', sign: 1, top: top };
			if (file === 'contact.html' && !right) return { sel: '.contact-about-turn__flip', sign: 1, top: top };
			return null;
		}
		function foldClip(box, cornerX, cornerY, fx, fy, W, H, flapOnly) {
			const vx = fx - cornerX;
			const vy = fy - cornerY;
			const len = Math.hypot(vx, vy);
			if (len < 8) return 'polygon(0 0, 0 0, 0 0)';
			const nx = vx / len;
			const ny = vy / len;
			const mx = (cornerX + fx) / 2;
			const my = (cornerY + fy) / 2;
			const side = (x, y) => (x - mx) * nx + (y - my) * ny;
			const verts = [[0, 0], [W, 0], [W, H], [0, H]];
			const hits = [];
			for (let i = 0; i < 4; i++) {
				const a = verts[i];
				const b = verts[(i + 1) % 4];
				const s1 = side(a[0], a[1]);
				const s2 = side(b[0], b[1]);
				if ((s1 >= -0.4 && s2 < -0.4) || (s1 < -0.4 && s2 >= -0.4)) {
					const t = s1 / (s1 - s2);
					hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
				}
			}
			if (hits.length < 2) return 'polygon(0 0, 0 0, 0 0)';
			const a11 = 1 - 2 * nx * nx;
			const a21 = -2 * nx * ny;
			const a12 = -2 * nx * ny;
			const a22 = 1 - 2 * ny * ny;
			const tx = 2 * nx * nx * mx + 2 * nx * ny * my;
			const ty = 2 * nx * ny * mx + 2 * ny * ny * my;
			const reflect = (p) => [a11 * p[0] + a12 * p[1] + tx, a21 * p[0] + a22 * p[1] + ty];
			const peeled = [];
			for (let i = 0; i < 4; i++) {
				const a = verts[i];
				const b = verts[(i + 1) % 4];
				const s1 = side(a[0], a[1]);
				const s2 = side(b[0], b[1]);
				if (s1 < -0.4) peeled.push(a);
				if ((s1 >= -0.4 && s2 < -0.4) || (s1 < -0.4 && s2 >= -0.4)) {
					const t = s1 / (s1 - s2);
					peeled.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
				}
			}
			if (peeled.length < 3) return 'polygon(0 0, 0 0, 0 0)';
			// Hover only covers the folded flap. The page on the other side of the crease stays put.
			const local = flapOnly
				? peeled.map(reflect)
				: [hits[0], [cornerX, cornerY], hits[1], [fx, fy]];
			const outset = flapOnly ? 0.5 : 6;
			let cx = 0;
			let cy = 0;
			local.forEach((p) => { cx += p[0]; cy += p[1]; });
			cx /= local.length;
			cy /= local.length;
			const pts = local.map((p) => {
				const dx = p[0] - cx;
				const dy = p[1] - cy;
				const d = Math.hypot(dx, dy) || 1;
				return [(box.left + p[0] + (dx / d) * outset).toFixed(1), (box.top + p[1] + (dy / d) * outset).toFixed(1)];
			});
			return 'polygon(' + pts.map((p) => p[0] + 'px ' + p[1] + 'px').join(',') + ')';
		}
		function sheetSize(flipEl) {
			const box = flipEl.getBoundingClientRect();
			return {
				box: box,
				W: Math.max(1, flipEl.offsetWidth || box.width || 0),
				H: Math.max(1, flipEl.offsetHeight || box.height || 0)
			};
		}
		function hoverTarget(state) {
			const dim = sheetSize(state.flipEl);
			const W = dim.W;
			const H = dim.H;
			const fx = Math.max(-12, Math.min(W + 12, state.mx - dim.box.left));
			const fy = Math.max(-12, Math.min(H + 12, state.my - dim.box.top));
			const sideGrab = state.cornerId === 'ml' || state.cornerId === 'mr';
			const cornerY = sideGrab ? sideGrabY(dim, state.my) : edgeGrabY(dim, state.my);
			// Hover-fold stopper ved den røde margin (hjørne + kant) — ellers dækker den MENU.
			// Rigtig page-drag er uændret og kan stadig folde hele vejen.
			const limit = sideRedLimit(dim.box, state.sign);
			const tipX = state.sign < 0
				? Math.max(W - limit, Math.min(W + 12, fx))
				: Math.min(limit, Math.max(-12, fx));
			return { fx: tipX, fy: sideGrab ? cornerY : fy, cornerY: cornerY, W: W, H: H, box: dim.box };
		}
		function restTarget(state) {
			const dim = sheetSize(state.flipEl);
			const cornerX = state.sign < 0 ? dim.W : 0;
			const cornerY = (state.cornerY == null) ? dim.H : state.cornerY;
			return { fx: cornerX, fy: cornerY, cornerY: cornerY, W: dim.W, H: dim.H, box: dim.box };
		}
		function paintSnap(state) {
			const flipEl = state.flipEl;
			if (!flipEl || !flipEl.isConnected) return;
			const dim = sheetSize(flipEl);
			const cornerX = state.sign < 0 ? dim.W : 0;
			const cornerY = (state.cornerY == null) ? dim.H : state.cornerY;
			flipEl._mskPaperSideBand = false;
			flipEl._mskPaperCornerY = cornerY;
			flipEl._mskPaperTx = dim.box.left + state.fx;
			flipEl._mskPaperTy = dim.box.top + state.fy;
			flipEl._mskPaperAnim = false;
			flipEl._mskHoldFx = null;
			const len = Math.hypot(state.fx - cornerX, state.fy - cornerY);
			// Snap er allerede klipset til rød margin i hoverTarget — hold peelen inden for den zone.
			const snapMax = mskIsFingerTablet() ? 0.34 : 0.22;
			try { mskPaintPaperDrag(flipEl, Math.min(snapMax, len / Math.max(1, dim.W)), state.sign, true); } catch {}
			const curl = flipEl._mskLiveCurl;
			if (curl && curl.front) curl.front.style.setProperty('opacity', '0', 'important');
			if (curl && curl.flap) {
				curl.flap.querySelectorAll('iframe').forEach((fr) => {
					fr.style.setProperty('visibility', 'visible', 'important');
					mskStripBuildStamp(fr);
				});
			}
			if (!state.overlay) return;
			state.overlay.classList.remove('swap-under-left', 'swap-under-right');
			state.overlay.style.clipPath = foldClip(dim.box, cornerX, cornerY, state.fx, state.fy, dim.W, dim.H, true);
		}
		function clearSnap(state) {
			if (!state) return;
			const flipEl = state.flipEl;
			const overlay = state.overlay;
			try {
				if (overlay) {
					overlay.style.transition = 'none';
					overlay.style.opacity = '0';
					overlay.style.clipPath = 'polygon(0px 0px, 0px 0px, 0px 0px)';
					overlay.classList.remove('msk-snap-hover', 'swap-under-left', 'swap-under-right');
					overlay.querySelectorAll('[class*="__under"], [class*="under-frame"]').forEach((el) => {
						el.style.removeProperty('left');
						el.style.removeProperty('opacity');
						el.style.removeProperty('visibility');
						el.style.removeProperty('transition');
					});
					void overlay.offsetWidth;
					overlay.style.transition = '';
					overlay.style.opacity = '';
					overlay.style.clipPath = '';
				}
			} catch {}
			try {
				if (flipEl && flipEl.isConnected) {
					flipEl._mskPaperCornerY = null;
					flipEl._mskPaperSideBand = false;
					flipEl._mskPaperTx = null;
					flipEl._mskPaperTy = null;
					flipEl._mskPaperAnim = false;
					const curl = flipEl._mskLiveCurl;
					if (curl) {
						if (curl.front) {
							curl.front.style.clipPath = '';
							curl.front.style.opacity = '';
						}
						if (curl.flap) {
							curl.flap.style.display = 'none';
							curl.flap.querySelectorAll('iframe').forEach((fr) => {
								fr.style.removeProperty('visibility');
							});
						}
					}
					flipEl.style.transform = '';
					flipEl.style.background = '';
					flipEl.style.overflow = '';
				}
			} catch {}
		}
		function tickSnap(state) {
			const side = state.side;
			if (snaps[side] !== state) return;
			if (pageIsTurning() || !state.flipEl || !state.flipEl.isConnected) {
				clearSnap(state);
				snaps[side] = null;
				return;
			}
			const goal = state.releasing ? restTarget(state) : hoverTarget(state);
			const age = performance.now() - state.t0;
			if (state.releasing) {
				state.fx += (goal.fx - state.fx) * 0.32;
				state.fy += (goal.fy - state.fy) * 0.32;
			} else if (age < 160) {
				const u = Math.min(1, age / 160);
				const snap = 1 + 2.4 * Math.pow(u - 1, 3) + 1.4 * Math.pow(u - 1, 2);
				const gain = Math.min(1.18, 0.34 + 0.84 * snap);
				state.fx += (goal.fx - state.fx) * gain;
				state.fy += (goal.fy - state.fy) * gain;
			} else {
				state.fx = goal.fx;
				state.fy = goal.fy;
			}
			state.cornerY = goal.cornerY;
			paintSnap(state);
			const left = Math.hypot(goal.fx - state.fx, goal.fy - state.fy);
			if (state.releasing && left < 1.2) {
				clearSnap(state);
				snaps[side] = null;
				return;
			}
			state.raf = requestAnimationFrame(() => tickSnap(state));
		}
		function followSnap(cornerId, x, y) {
			if (pageIsTurning()) return;
			const side = sideOf(cornerId);
			const spec = snapTarget(cornerId);
			const flipEl = spec && document.querySelector(spec.sel);
			const overlay = flipEl && flipEl.closest('[class*="-transition"]');
			if (!flipEl || !overlay) return;
			let state = snaps[side];
			if (state && state.flipEl !== flipEl) {
				if (state.raf) cancelAnimationFrame(state.raf);
				clearSnap(state);
				state = null;
				snaps[side] = null;
			}
			if (!state) {
				const dim = sheetSize(flipEl);
				const sideGrab = cornerId === 'ml' || cornerId === 'mr';
				const grabY = sideGrab ? sideGrabY(dim, y) : edgeGrabY(dim, y);
				overlay.style.transition = 'none';
				overlay.style.clipPath = 'polygon(0px 0px, 0px 0px, 0px 0px)';
				overlay.classList.add('msk-snap-hover');
				state = {
					side: side,
					cornerId: cornerId,
					flipEl: flipEl,
					overlay: overlay,
					sign: spec.sign,
					mx: x,
					my: y,
					fx: spec.sign < 0 ? dim.W : 0,
					fy: grabY,
					cornerY: grabY,
					releasing: false,
					t0: performance.now(),
					raf: 0
				};
				snaps[side] = state;
				state.raf = requestAnimationFrame(() => tickSnap(state));
				return;
			}
			state.cornerId = cornerId;
			state.mx = x;
			state.my = y;
			state.releasing = false;
			if (!state.raf) state.raf = requestAnimationFrame(() => tickSnap(state));
		}
		function dropForDrag() {
			['left', 'right'].forEach((side) => {
				const state = snaps[side];
				if (!state) return;
				if (state.raf) cancelAnimationFrame(state.raf);
				clearSnap(state);
				snaps[side] = null;
			});
		}
		// Handoff til rigtig page-drag: stop snap-raf, men behold overlay/curl så peelen ikke nulstilles.
		function softParkSnapsForDrag() {
			['left', 'right'].forEach((side) => {
				const state = snaps[side];
				if (!state) return;
				if (state.raf) cancelAnimationFrame(state.raf);
				state.raf = 0;
				try {
					const curl = state.flipEl && state.flipEl._mskLiveCurl;
					if (curl && curl.front) {
						curl.front.style.removeProperty('opacity');
					}
					if (state.overlay) {
						state.overlay.classList.remove('msk-snap-hover');
						state.overlay.style.clipPath = '';
						state.overlay.style.opacity = '';
						state.overlay.style.transition = '';
					}
				} catch {}
				snaps[side] = null;
			});
		}
		function cornerUnderPointer(x, y) {
			let file = '';
			try { file = ((location.pathname || '').split('/').pop() || '').toLowerCase(); } catch {}
			const candidates = [];
			if (file === 'projects.html') candidates.push({ sel: '.projects-about-turn__flip', sign: -1 });
			if (file === 'about.html') {
				candidates.push({ sel: '.about-contact-turn__flip', sign: -1 });
				candidates.push({ sel: '.about-projects-turn__flip', sign: 1 });
			}
			if (file === 'contact.html') candidates.push({ sel: '.contact-about-turn__flip', sign: 1 });
			let hit = '';
			let best = Infinity;
			candidates.forEach((c) => {
				const el = document.querySelector(c.sel);
				if (!el) return;
				const box = el.getBoundingClientRect();
				if (box.width < 40 || box.height < 40) return;
				// Snap starts in the corner, a little before the pointer reaches the very edge.
				const reach = mskIsFingerTablet()
					? Math.max(220, Math.min(400, Math.hypot(box.width, box.height) / 4.2))
					: Math.hypot(box.width, box.height) / 6.5;
				const lx = x - box.left;
				const ly = y - box.top;
				if (lx < -20 || ly < -20 || lx > box.width + 20 || ly > box.height + 20) return;
				const fromOuter = c.sign < 0 ? (box.width - lx) : lx;
				const fromTop = ly;
				const fromBot = box.height - ly;
				if (fromOuter > reach) return;
				let id;
				if (fromTop <= reach && fromTop <= fromBot) id = c.sign < 0 ? 'tr' : 'tl';
				else if (fromBot <= reach) id = c.sign < 0 ? 'br' : 'bl';
				else {
					if (fromOuter > sideRedLimit(box, c.sign)) return;
					id = c.sign < 0 ? 'mr' : 'ml';
				}
				const score = Math.max(0, fromOuter) + ((id === 'ml' || id === 'mr') ? 0 : Math.min(fromTop, fromBot));
				if (score >= best) return;
				best = score;
				hit = id;
			});
			return hit;
		}
		function releaseSnaps(exceptId) {
			const keep = exceptId ? sideOf(exceptId) : '';
			['left', 'right'].forEach((side) => {
				const state = snaps[side];
				if (!state || side === keep) return;
				state.releasing = true;
				if (!state.raf) state.raf = requestAnimationFrame(() => tickSnap(state));
			});
		}
		function onHoverMove(e) {
			if (!e || pageIsTurning()) return;
			// Mens knappen er nede: følg stadig snap (ellers fryser den lille fold — IMG_7907).
			if (e.buttons) {
				const active = snaps.left || snaps.right;
				if (active && !active.releasing) {
					followSnap(active.cornerId, e.clientX, e.clientY);
				}
				return;
			}
			const id = cornerUnderPointer(e.clientX, e.clientY);
			if (!id) { releaseSnaps(''); return; }
			releaseSnaps(id);
			followSnap(id, e.clientX, e.clientY);
		}
		document.addEventListener('pointermove', onHoverMove, true);
		document.addEventListener('mousemove', onHoverMove, true);
		document.addEventListener('pointerdown', (e) => {
			const onHandle = !!(e && e.target && e.target.closest && e.target.closest('.page-turn-handle'));
			if (onHandle) softParkSnapsForDrag();
			else dropForDrag();
		}, true);
		document.addEventListener('pointerleave', () => { releaseSnaps(''); }, true);
	})();

	console.log('Portfolio website loaded successfully!');

	/** Telefon portræt: layout-viewport kan blive >640px ved zoom — hold mobil-layout (screen.* + orientation, som CSS max-width ikke kan). */
	(function initPhonePortraitZoomStable() {
		function updatePhonePortraitZoomStable() {
			try {
				const sw = window.screen && window.screen.width ? window.screen.width : 0;
				const sh = window.screen && window.screen.height ? window.screen.height : 0;
				const shortSide = Math.min(sw, sh);
				const phoneLike = shortSide > 0 && shortSide <= 640;
				const portrait = window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
				document.documentElement.classList.toggle('phone-portrait-zoom-stable', phoneLike && portrait);
			} catch (_) {}
		}
		updatePhonePortraitZoomStable();
		window.addEventListener('orientationchange', function () {
			setTimeout(updatePhonePortraitZoomStable, 100);
		});
		window.addEventListener('resize', function () {
			setTimeout(updatePhonePortraitZoomStable, 100);
		});
	})();

	function closeMobileBurgerMenu(instant) {
		try { document.body.classList.remove('nav-open'); } catch {}
		try {
			const btn = document.querySelector('.nav-toggle');
			if (btn) {
				btn.setAttribute('aria-expanded', 'false');
				btn.setAttribute('aria-label', 'Åbn menu');
			}
		} catch {}
		// Ved sidebladning: skjul pop-up med det samme (ingen 200ms fade ovenpå peelen).
		if (instant) {
			try {
				document.body.classList.add('nav-menu-hide-instant');
				window.setTimeout(() => {
					try {
						/* Hold skjult mens telefon-peel kører — ellers kan MENU komme tilbage over LinkedIn. */
						if (document.body.classList.contains('msk-phone-peel-nav-lock')) return;
						document.body.classList.remove('nav-menu-hide-instant');
					} catch {}
				}, 80);
			} catch {}
		}
	}

	/** Telefon MENU-peel: menu z-index 450000 > peel 9999 — skjul navbar hele peelen. */
	function mskPhonePeelNavLock(on) {
		try {
			if (on) {
				closeMobileBurgerMenu(true);
				document.body.classList.add('msk-phone-peel-nav-lock', 'nav-menu-hide-instant');
			} else {
				document.body.classList.remove('msk-phone-peel-nav-lock', 'nav-menu-hide-instant');
			}
		} catch {}
	}

	// Capture: luk burger før page-flip handlers (nogle stopper propagation).
	document.addEventListener('click', (e) => {
		try {
			if (!document.body.classList.contains('nav-open')) return;
			const a = e.target && e.target.closest ? e.target.closest('.nav-menu a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (!hrefAttr || hrefAttr.startsWith('#')) return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			closeMobileBurgerMenu(true);
		} catch {}
	}, true);

	function isPhoneViewport() {
		try {
			if (!window.matchMedia) return false;
			try {
				if (document.documentElement.classList.contains('phone-portrait-zoom-stable')) return true;
			} catch {}
			if (window.matchMedia('(max-width: 640px)').matches) return true;
			if (window.matchMedia('(min-width: 641px) and (max-width: 1366px) and (hover: none) and (pointer: coarse)').matches)
				return true;
			/* iPad portræt i DevTools og smalle portræt-vinduer: samme burger-layout som tablet-CSS */
			if (window.matchMedia('(min-width: 641px) and (max-width: 1366px) and (orientation: portrait)').matches) return true;
			if (window.matchMedia('(min-width: 641px) and (max-width: 1366px) and (max-aspect-ratio: 1/1)').matches) return true;
			if (window.matchMedia('(max-height: 520px) and (orientation: landscape) and (hover: none) and (pointer: coarse)').matches) return true;
			return false;
		} catch {
			return false;
		}
	}

	// Mobile burger menu (phones; CSS shows .nav-toggle + dropdown only under max-width: 640px)
	(function initMobileBurgerMenu() {
		try {
			if (document.documentElement && (
				document.documentElement.classList.contains('transition-preview') ||
				document.documentElement.classList.contains('home-book-preview')
			)) return;
		} catch {}

		const nav = document.querySelector('.navbar');
		if (!nav) return;
		const container = nav.querySelector('.nav-container') || nav;
		const menu = nav.querySelector('.nav-menu');
		if (!menu) return;

		/* msk-nav-boot.js already bound MENU clicks — keep that fast path. */
		const existingToggle = nav.querySelector('.nav-toggle');
		const alreadyBound = !!(existingToggle && existingToggle.getAttribute('data-msk-nav-bound') === '1');

		let scrim = document.querySelector('.nav-scrim');
		if (!scrim) {
			scrim = document.createElement('div');
			scrim.className = 'nav-scrim';
			scrim.setAttribute('aria-hidden', 'true');
			document.body.appendChild(scrim);
		}

		let button = existingToggle;
		if (!button) {
			button = document.createElement('button');
			button.type = 'button';
			button.className = 'nav-toggle';
			button.setAttribute('aria-label', 'Åbn menu');
			button.setAttribute('aria-expanded', 'false');

			const menuId = (menu.getAttribute('id') || '').trim() || 'site-nav-menu';
			menu.setAttribute('id', menuId);
			button.setAttribute('aria-controls', menuId);

			const bars = document.createElement('span');
			bars.className = 'nav-toggle__bars';
			const mid = document.createElement('span');
			bars.appendChild(mid);

			const label = document.createElement('span');
			label.className = 'nav-toggle__label';
			label.textContent = 'Menu';

			button.appendChild(bars);
			button.appendChild(label);

			container.insertBefore(button, container.firstChild);
		}

		function setOpen(nextOpen) {
			document.body.classList.toggle('nav-open', !!nextOpen);
			button.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
			button.setAttribute('aria-label', nextOpen ? 'Luk menu' : 'Åbn menu');
		}

		function isBurgerVisible() {
			try {
				if (!window.getComputedStyle) return false;
				const cs = window.getComputedStyle(button);
				return !!(cs && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0');
			} catch { return false; }
		}

		function isOpen() {
			return document.body.classList.contains('nav-open');
		}

		if (!alreadyBound) {
			button.setAttribute('data-msk-nav-bound', '1');
			button.addEventListener('click', () => setOpen(!isOpen()));
			scrim.addEventListener('click', () => setOpen(false));

			/*
			 * Én navigation pr. tryk: tidligere pointerup + touchend + click kunne udløse flere location.assign
			 * (Safari + Chrome → netværksfejl). Book-/AI-flip kører på document capture og sætter preventDefault —
			 * her i bubble-fasen ser vi defaultPrevented og styrer kun menu + “almindelige” links.
			 */
			menu.addEventListener('click', (e) => {
				try {
					if (!isBurgerVisible() && !isOpen()) return;

					const a = e.target && e.target.closest ? e.target.closest('a') : null;
					if (!a || !menu.contains(a)) return;
					const hrefAttr = (a.getAttribute('href') || '').trim();
					if (!hrefAttr || hrefAttr.startsWith('#')) return;
					if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

					try { closeMobileBurgerMenu(true); } catch {}

					if (e.defaultPrevented) {
						return;
					}

					const now = Date.now();
					if (now - __mskMenuNavGateMs < 650) {
						try { e.preventDefault(); } catch {}
						return;
					}
					__mskMenuNavGateMs = now;

					try { e.preventDefault(); } catch {}
					try { e.stopPropagation(); } catch {}
					/* Append stable ?v= once; never _t (Date.now nav loops Safari). */
					let goHref = a.href;
					try {
						const u = new URL(a.href, location.href);
						if (u.searchParams.has('_t')) u.searchParams.delete('_t');
						if (u.searchParams.has('msknet')) u.searchParams.delete('msknet');
						if (window.mskAssetV && !u.searchParams.has('v') && !u.searchParams.has('preview') && !u.searchParams.has('book')) {
							u.searchParams.set('v', window.mskAssetV);
						}
						goHref = u.pathname.split('/').pop() + u.search + u.hash;
					} catch (_) {}
					try {
						window.location.assign(goHref);
					} catch {
						try {
							window.location.href = goHref;
						} catch {}
					}
				} catch (_) {}
			});

			window.addEventListener('keydown', (e) => {
				if (e.key === 'Escape') setOpen(false);
			});
		}

		window.addEventListener('resize', () => {
			if (!isPhoneViewport()) {
				try { closeMobileBurgerMenu(); } catch (_) {}
				try { if (typeof window.__mskNavClose === 'function') window.__mskNavClose(); } catch (_) {}
			}
		});

		/* iPad m.fl.: ved rotation kan layout-opdatering og burger-@media være ude af trit — luk menu og ryd overflow-lock */
		window.addEventListener('orientationchange', () => {
			const unlock = () => {
				try {
					closeMobileBurgerMenu();
				} catch (_) {}
				try {
					if (typeof window.__mskNavClose === 'function') window.__mskNavClose();
				} catch (_) {}
				try {
					if (!document.body.classList.contains('msk-asset-lightbox-open')) {
						document.body.style.removeProperty('overflow');
					}
				} catch (_) {}
			};
			unlock();
			setTimeout(unlock, 120);
			setTimeout(unlock, 380);
		});
	})();

	function getPageFlipMs(fallbackMs) {
		try {
			const root = document.documentElement;
			if (!root || !window.getComputedStyle) return fallbackMs;
			const raw = window.getComputedStyle(root).getPropertyValue('--pageFlipMs').trim();
			if (!raw) return fallbackMs;
			const m = raw.match(/^([0-9]*\\.?[0-9]+)\\s*(ms|s)?$/i);
			if (!m) return fallbackMs;
			const n = Number(m[1]);
			if (!Number.isFinite(n)) return fallbackMs;
			const unit = (m[2] || 'ms').toLowerCase();
			return unit === 's' ? Math.round(n * 1000) : Math.round(n);
		} catch {
			return fallbackMs;
		}
	}

	function getCssVarMsFromEl(el, varName, fallbackMs) {
		try {
			if (!el || !window.getComputedStyle) return fallbackMs;
			const raw = window.getComputedStyle(el).getPropertyValue(varName).trim();
			if (!raw) return fallbackMs;
			const m = raw.match(/^([0-9]*\\.?[0-9]+)\\s*(ms|s)?$/i);
			if (!m) return fallbackMs;
			const n = Number(m[1]);
			if (!Number.isFinite(n)) return fallbackMs;
			const unit = (m[2] || 'ms').toLowerCase();
			return unit === 's' ? Math.round(n * 1000) : Math.round(n);
		} catch {
			return fallbackMs;
		}
	}

	function getPageFlipEase(fallbackEase) {
		try {
			const root = document.documentElement;
			if (!root || !window.getComputedStyle) return fallbackEase;
			const raw = window.getComputedStyle(root).getPropertyValue('--pageFlipEase').trim();
			return raw || fallbackEase;
		} catch {
			return fallbackEase;
		}
	}

	function angleDegFromMatrix3d(transformStr) {
		try {
			const s = String(transformStr || '').trim();
			if (!s || s === 'none') return null;
			if (!s.startsWith('matrix3d(') || !s.endsWith(')')) return null;
			const nums = s.slice(9, -1).split(',').map((v) => Number(String(v).trim()));
			if (nums.length !== 16 || nums.some((n) => !Number.isFinite(n))) return null;
			// CSS matrix3d is column-major. For rotateY(θ): m11 = cosθ, m31 = sinθ.
			const m11 = nums[0];
			const m31 = nums[8];
			const rad = Math.atan2(m31, m11);
			return (rad * 180) / Math.PI;
		} catch {
			return null;
		}
	}

	function navigateAfterFlip({ element, fallbackMs, href }) {
		let done = false;
		function finish() {
			if (done) return;
			done = true;
			try { window.location.href = href; } catch {}
		}
		try {
			if (element && element.addEventListener) {
				element.addEventListener('animationend', finish, { once: true });
				element.addEventListener('animationcancel', finish, { once: true });
			}
		} catch {}
		window.setTimeout(finish, Math.max(0, Number(fallbackMs) || 0));
	}

	// Paper curl on computer, tablet and phone.
	/** Telefon (PT+LS): ingen kant-træk — MENU må stadig bladre (paper-paint, ikke rå rotateY). */
	function mskIsPhoneMenuNavOnly() {
		try {
			const html = document.documentElement;
			if (html.classList.contains('phone-portrait-zoom-stable')) return true;
			if (html.classList.contains('msk-projects-phone-portrait')) return true;
			if (html.classList.contains('msk-projects-phone-landscape')) return true;
			if (html.classList.contains('msk-projects-phone-aspect-ls')) return true;
			if (html.classList.contains('msk-projects-phone-aspect-pt')) return true;
			const iw = Math.round(window.innerWidth || 0);
			const ih = Math.round(window.innerHeight || 0);
			/* Phone-bånd (inkl. LS ~932×430) — ellers prewarm’ede peel-iframes på landskab. */
			if (iw > 0 && ih > 0 && Math.max(iw, ih) <= 1024 && Math.min(iw, ih) <= 640) return true;
			if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) return true;
			return iw > 0 && iw <= 640;
		} catch (_) {
			return false;
		}
	}
	try { window.mskIsPhoneMenuNavOnly = mskIsPhoneMenuNavOnly; } catch (_) {}
	/** Synlig burger: top-offset så peel-handle ikke dækker MENU. */
	function mskNavMenuPeelCutTopPx() {
		try {
			const btn = document.querySelector('.nav-toggle');
			if (!btn) return 0;
			const cs = window.getComputedStyle ? window.getComputedStyle(btn) : null;
			if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return 0;
			let top = 56;
			try {
				const raw = getComputedStyle(document.documentElement).getPropertyValue('--navBarTotal');
				const n = parseFloat(raw);
				if (n > 20) top = n;
			} catch (_) {}
			try {
				const r = btn.getBoundingClientRect();
				if (r.bottom > 8) top = Math.max(top, r.bottom);
			} catch (_) {}
			return Math.round(top + 14);
		} catch (_) {
			return 0;
		}
	}
	/** MENU/burger-zone — peel må ikke starte her (handle kan ligge ovenpå). */
	function mskPointerHitsNavChrome(e) {
		try {
			const t = e && e.target;
			if (t && t.closest && t.closest('.navbar, .nav-toggle, .nav-menu, .nav-scrim')) return true;
			const x = e && typeof e.clientX === 'number' ? e.clientX : NaN;
			const y = e && typeof e.clientY === 'number' ? e.clientY : NaN;
			if (!(x >= 0) || !(y >= 0)) return false;
			const btn = document.querySelector('.nav-toggle');
			if (!btn) return false;
			const cs = window.getComputedStyle ? window.getComputedStyle(btn) : null;
			if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return false;
			const r = btn.getBoundingClientRect();
			if (!(r.width > 2 && r.height > 2)) return false;
			const padX = 22;
			const padY = 18;
			let zoneBottom = r.bottom + padY;
			try {
				const nav = document.querySelector('.navbar');
				if (nav) zoneBottom = Math.max(zoneBottom, nav.getBoundingClientRect().bottom + padY);
			} catch (_) {}
			const zoneRight = Math.max(r.right + padX, 176);
			if (x <= zoneRight && y <= zoneBottom) return true;
			return false;
		} catch (_) {
			return false;
		}
	}
	try { window.mskPointerHitsNavChrome = mskPointerHitsNavChrome; } catch (_) {}
	try { window.mskNavMenuPeelCutTopPx = mskNavMenuPeelCutTopPx; } catch (_) {}
	function mskIsTabletPaperDrag() {
		try {
			/* Kant-peel kun tablet/desktop — telefon MENU bruger paper-paint (ikke kant-træk). */
			const w = Math.round(window.innerWidth || 0);
			const h = Math.round(window.innerHeight || 0);
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return false;
			return w >= 280 && h >= 280;
		} catch {
			return false;
		}
	}
	/** Phone LS / one-page: mere “papir-modstand” tidligt — samme langsomme peel-feel som venstre side. */
	function mskPhoneLsPeelEase(raw) {
		const p = Math.max(0, Math.min(1, Number(raw) || 0));
		try {
			if (typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()) {
				/* ease-in: langsom start, fuld peel ved kanten */
				return Math.pow(p, 1.42);
			}
		} catch (_) {}
		return p;
	}
	/**
	 * Telefon MENU: samme papir-peel som tablet-drag (bladre), ikke flad translateX.
	 * sign -1 = Projekter→Om mig (højre hjørne), +1 = Om mig→Projekter (venstre hjørne).
	 */
	function mskAnimatePhoneMenuPaperFlip(flipEl, sign, ms, onDone) {
		if (!flipEl) {
			try { if (typeof onDone === 'function') onDone(); } catch (_) {}
			return;
		}
		try { mskPhonePeelNavLock(true); } catch (_) {}
		const fast = !!(flipEl && flipEl._mskPhoneMenuChainFast);
		/* MENU leaf-chain: ~1.8× slower than the old 300–400ms hops so peels stay readable. */
		const dur = Math.max(560, Math.min(1400, Number(ms) || (fast ? 720 : 820)));
		const dir = sign < 0 ? -1 : 1;
		const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
		/* Slight ease-out bias: linger a bit longer mid/late so the curl is readable. */
		const ease = (u) => 1 - Math.pow(1 - u, 2.35);
		try {
			const overlay = flipEl.closest(
				'.projects-about-transition, .about-projects-transition, .about-contact-transition, .contact-about-transition, .about-biocv-transition, .msk-phone-leaf-chain'
			);
			if (overlay) {
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				try {
					overlay.querySelectorAll(
						'.projects-about-turn__flip, .about-projects-turn__flip, .about-contact-turn__flip, .contact-about-turn__flip, .about-biocv-turn__flip, .msk-phone-leaf-chain__flip, ' +
						'.projects-about-under, .about-projects-turn__under, .about-contact-turn__under, .contact-about-turn__under, .about-biocv-under, .msk-phone-leaf-chain__under'
					).forEach((el) => {
						el.style.setProperty('left', '0px', 'important');
						el.style.setProperty('right', 'auto', 'important');
						el.style.setProperty('width', '100vw', 'important');
						el.style.setProperty('height', '100%', 'important');
					});
				} catch (_) {}
			}
			flipEl._mskPhoneMenuPaper = true;
			flipEl.style.animation = 'none';
			flipEl.style.transition = 'none';
			flipEl.style.setProperty('left', '0px', 'important');
			flipEl.style.setProperty('width', '100vw', 'important');
			flipEl.style.setProperty('height', '100%', 'important');
			const box = flipEl.getBoundingClientRect();
			const W = Math.max(1, box.width || window.innerWidth || 1);
			const H = Math.max(1, box.height || window.innerHeight || 1);
			/* Start i ydre nederste hjørne — klassisk bladre-greb */
			const grabX = dir < 0 ? box.left + W * 0.94 : box.left + W * 0.06;
			const grabY = box.top + H * 0.9;
			flipEl._mskPaperGrabX = grabX;
			flipEl._mskPaperGrabY = grabY;
			flipEl._mskPaperTx = grabX;
			flipEl._mskPaperTy = grabY;
			flipEl._mskPaperCornerY = null;
			flipEl._mskPaperEdgeDrag = false;
			flipEl._mskPaperAnim = false;
			flipEl._mskPaperSettling = false;
			flipEl._mskHoldFx = null;
			flipEl._mskHoldFy = null;
			flipEl._mskHoldP = null;
			/* Finger-mål: hen over siden til modsatt kant */
			flipEl._mskPhoneMenuEndX = dir < 0 ? box.left - W * 0.12 : box.left + W * 1.12;
			flipEl._mskPhoneMenuEndY = box.top + H * 0.42;
			flipEl._mskPhoneMenuGrabX = grabX;
			flipEl._mskPhoneMenuGrabY = grabY;
		} catch (_) {}
		const paint = (p) => {
			try {
				const gx = flipEl._mskPhoneMenuGrabX;
				const gy = flipEl._mskPhoneMenuGrabY;
				const ex = flipEl._mskPhoneMenuEndX;
				const ey = flipEl._mskPhoneMenuEndY;
				if (typeof gx === 'number' && typeof ex === 'number') {
					flipEl._mskPaperTx = gx + (ex - gx) * p;
					flipEl._mskPaperTy = gy + (ey - gy) * p;
				}
				flipEl._mskPaperSettling = false;
				flipEl._mskPaperAnim = true;
				mskPaintPaperDrag(flipEl, p, dir, true);
				flipEl._mskPaperAnim = false;
			} catch (_) {}
		};
		try { paint(0.02); } catch (_) {}
		const step = (now) => {
			const u = Math.max(0, Math.min(1, ((now || Date.now()) - t0) / dur));
			paint(ease(u));
			if (u < 1) requestAnimationFrame(step);
			else {
				try { flipEl._mskPhoneMenuPaper = false; } catch (_) {}
				try { if (typeof onDone === 'function') onDone(); } catch (_) {}
			}
		};
		requestAnimationFrame(step);
	}

	/**
	 * Telefon MENU: springer flere led (Projekter↔bio↔CV↔Kontakt) =
	 * samme papir-bladre, hurtigt efter hinanden, én navigation til sidst.
	 */
	(function initPhoneMenuLeafChain() {
		const ORDER = ['projects', 'bio', 'cv', 'contact'];
		const FINAL_HREF = {
			projects: 'projects.html',
			bio: 'about.html',
			cv: 'about.html#cv',
			contact: 'contact.html'
		};
		let busy = false;

		function previewSrc(key) {
			const v = window.mskAssetV || '';
			if (key === 'projects') return 'projects.html?preview=1&v=' + v;
			if (key === 'bio') return 'about.html?preview=1&phonePage=bio&v=' + v;
			if (key === 'cv') return 'about.html?preview=1&phonePage=cv&v=' + v;
			if (key === 'contact') return 'contact.html?preview=1&v=' + v;
			return '';
		}

		function currentKey() {
			try {
				const path = (window.location.pathname || '').toLowerCase();
				if (path.endsWith('/projects.html') || path.endsWith('projects.html')) return 'projects';
				if (path.endsWith('/contact.html') || path.endsWith('contact.html')) return 'contact';
				if (path.endsWith('/about.html') || path.endsWith('about.html')) {
					const hash = (window.location.hash || '').toLowerCase();
					if (hash === '#cv' || hash === '#udmaerkelser') return 'cv';
					if (document.documentElement.classList.contains('msk-about-phone-cv')) return 'cv';
					return 'bio';
				}
			} catch (_) {}
			return null;
		}

		function targetKeyFromHref(hrefAttr) {
			const raw = String(hrefAttr || '').trim().toLowerCase();
			if (!raw) return null;
			const noQuery = raw.split('?')[0];
			if (noQuery === 'projects.html' || noQuery.endsWith('/projects.html')) return 'projects';
			if (noQuery === 'contact.html' || noQuery.endsWith('/contact.html')) return 'contact';
			if (
				noQuery === 'about.html#cv' ||
				noQuery === 'about.html#udmaerkelser' ||
				noQuery === '#cv' ||
				noQuery === '#udmaerkelser'
			) return 'cv';
			if (
				noQuery === 'about.html' ||
				noQuery === './about.html' ||
				noQuery === 'about.html#' ||
				noQuery === 'about.html#top' ||
				(noQuery.startsWith('about.html') && noQuery.indexOf('#cv') === -1 && noQuery.indexOf('#udmaerkelser') === -1)
			) return 'bio';
			return null;
		}

		function hopsBetween(fromKey, toKey) {
			const a = ORDER.indexOf(fromKey);
			const b = ORDER.indexOf(toKey);
			if (a < 0 || b < 0 || a === b) return [];
			const dir = b > a ? 1 : -1;
			const hops = [];
			for (let i = a; i !== b; i += dir) {
				hops.push({
					from: ORDER[i],
					to: ORDER[i + dir],
					sign: dir > 0 ? -1 : 1
				});
			}
			return hops;
		}

		function ensureOverlay() {
			let ov = document.querySelector('.msk-phone-leaf-chain');
			if (ov) return ov;
			ov = document.createElement('div');
			ov.className = 'msk-phone-leaf-chain msk-phone-menu-paper-flip';
			ov.setAttribute('aria-hidden', 'true');
			ov.innerHTML =
				'<div class="msk-phone-leaf-chain__under">' +
					'<iframe class="msk-phone-leaf-chain__frame msk-phone-leaf-chain__under-frame" title="" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>' +
				'</div>' +
				'<div class="msk-phone-leaf-chain__flip">' +
					'<div class="msk-phone-leaf-chain__flip-face msk-phone-leaf-chain__flip-face--front">' +
						'<iframe class="msk-phone-leaf-chain__frame msk-phone-leaf-chain__flip-front" title="" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>' +
					'</div>' +
					'<div class="msk-phone-leaf-chain__flip-face msk-phone-leaf-chain__flip-face--back" aria-hidden="true"></div>' +
				'</div>';
			document.body.appendChild(ov);
			return ov;
		}

		function resetFlip(flipEl) {
			if (!flipEl) return;
			try {
				if (flipEl._mskPaperSettleRaf) cancelAnimationFrame(flipEl._mskPaperSettleRaf);
				if (flipEl._mskPaperPaintRaf) cancelAnimationFrame(flipEl._mskPaperPaintRaf);
			} catch (_) {}
			flipEl._mskPaperSettleRaf = 0;
			flipEl._mskPaperPaintRaf = 0;
			flipEl._mskPaperQueued = null;
			flipEl._mskPaperCornerY = null;
			flipEl._mskPaperSideBand = false;
			flipEl._mskPaperTx = null;
			flipEl._mskPaperTy = null;
			flipEl._mskPaperAnim = false;
			flipEl._mskPaperSettling = false;
			flipEl._mskHoldFx = null;
			flipEl._mskHoldFy = null;
			flipEl._mskHoldP = null;
			flipEl.style.transition = '';
			flipEl.style.animation = 'none';
			flipEl.style.transform = 'none';
			flipEl.style.clipPath = '';
			const curl = flipEl._mskLiveCurl;
			if (curl) {
				try {
					if (curl.front) {
						curl.front.style.clipPath = '';
						curl.front.style.opacity = '';
					}
					if (curl.flap) {
						try { curl.flap.remove(); } catch (_) { curl.flap.style.display = 'none'; }
					}
					if (curl.shade) {
						try { curl.shade.remove(); } catch (_) {}
					}
				} catch (_) {}
				flipEl._mskLiveCurl = null;
			}
		}

		function setFrameSrc(fr, src) {
			return new Promise((resolve) => {
				if (!fr || !src) {
					resolve();
					return;
				}
				let done = false;
				const finish = () => {
					if (done) return;
					done = true;
					try { fr.removeEventListener('load', finish); } catch (_) {}
					resolve();
				};
				try {
					if ((fr.getAttribute('src') || '') === src) {
						finish();
						return;
					}
				} catch (_) {}
				try { fr.addEventListener('load', finish, { once: true }); } catch (_) {}
				try { fr.setAttribute('src', src); } catch (_) {
					try { fr.src = src; } catch (_) {}
				}
				window.setTimeout(finish, 260);
			});
		}

		function cleanupOverlay(ov) {
			try { document.body.classList.remove('msk-phone-leaf-chain-active'); } catch (_) {}
			try { mskPhonePeelNavLock(false); } catch (_) {}
			try {
				if (ov) ov.remove();
				else document.querySelectorAll('.msk-phone-leaf-chain').forEach((n) => n.remove());
			} catch (_) {}
			busy = false;
			try { window._mskPhoneLeafChainBusy = false; } catch (_) {}
		}

		function runChain(hops, finalHref) {
			if (!hops || !hops.length) {
				try { window.location.href = finalHref; } catch (_) {}
				return;
			}
			busy = true;
			try { window._mskPhoneLeafChainBusy = true; } catch (_) {}
			try { mskPhonePeelNavLock(true); } catch (_) {}
			try { document.body.style.overflow = 'hidden'; } catch (_) {}
			document.body.classList.add('msk-phone-leaf-chain-active');
			const ov = ensureOverlay();
			ov.classList.add('is-ready', 'is-turning');
			const flipEl = ov.querySelector('.msk-phone-leaf-chain__flip');
			const frontFr = ov.querySelector('.msk-phone-leaf-chain__flip-front');
			const underFr = ov.querySelector('.msk-phone-leaf-chain__under-frame');
			/* ~1.8× previous 340/400ms — multi-hop stays a touch snappier than single. */
			const hopMs = hops.length >= 3 ? 620 : (hops.length === 2 ? 700 : 780);

			const runHop = (idx) => {
				if (idx >= hops.length) {
					cleanupOverlay(ov);
					try { window.location.href = finalHref; } catch (_) {}
					return;
				}
				const hop = hops[idx];
				resetFlip(flipEl);
				if (flipEl) flipEl._mskPhoneMenuChainFast = true;
				Promise.all([
					setFrameSrc(frontFr, previewSrc(hop.from)),
					setFrameSrc(underFr, previewSrc(hop.to))
				]).then(() => {
					requestAnimationFrame(() => {
						mskAnimatePhoneMenuPaperFlip(flipEl, hop.sign, hopMs, () => {
							runHop(idx + 1);
						});
					});
				});
			};
			runHop(0);
		}

		document.addEventListener('click', (e) => {
			try {
				if (typeof mskIsPhoneMenuNavOnly !== 'function' || !mskIsPhoneMenuNavOnly()) return;
				if (busy || window._mskPhoneLeafChainBusy) {
					try { e.preventDefault(); } catch (_) {}
					try { e.stopImmediatePropagation(); } catch (_) {}
					return;
				}
				const a = e.target && e.target.closest ? e.target.closest('a') : null;
				if (!a) return;
				if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
				const hrefAttr = (a.getAttribute('href') || '').trim();
				const toKey = targetKeyFromHref(hrefAttr);
				if (!toKey) return;
				const fromKey = currentKey();
				if (!fromKey) return;
				const hops = hopsBetween(fromKey, toKey);
				/* Telefon: også ét led via leaf-chain (lazy iframe src) —
				 * undgå projects-about 5× preview-iframe prewarm/boot. */
				if (hops.length < 1) return;
				try { e.preventDefault(); } catch (_) {}
				try { e.stopImmediatePropagation(); } catch (_) {}
				const finalHref = FINAL_HREF[toKey] || hrefAttr;
				runChain(hops, finalHref);
			} catch (_) {}
		}, true);
	})();

	/** Tablet + telefon: samme fold-flap (portræt = blankt linjeret papir). Telefon må ikke skjule flappen. */
	function mskIsComputerLikeFoldViewport() {
		try {
			const html = document.documentElement;
			if (html.classList.contains('msk-projects-ipad-landscape')) return true;
			if (html.classList.contains('msk-projects-ipad-portrait')) return true;
			if (html.classList.contains('msk-projects-phone-portrait')) return true;
			if (html.classList.contains('phone-portrait-zoom-stable')) return true;
			if (window.matchMedia('(min-width: 641px) and (pointer: coarse)').matches) return true;
			if (window.matchMedia('(min-width: 1025px) and (max-width: 1420px) and (orientation: landscape) and (max-height: 1080px)').matches) return true;
			if (typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport()) return true;
			return false;
		} catch (_) {
			return false;
		}
	}
	function mskIsFingerTablet() {
		try {
			const w = Math.round(window.innerWidth || 0);
			const h = Math.round(window.innerHeight || 0);
			const shortSide = Math.min(w, h);
			const longSide = Math.max(w, h);
			// iPad Pro 13 landskab er ~1376 CSS-px; tillad op til ~1512 (ældre/nyere presets).
			if (shortSide < 600 || longSide > 1520) return false;
			const touch =
				window.matchMedia('(any-pointer: coarse)').matches ||
				window.matchMedia('(pointer: coarse)').matches ||
				window.matchMedia('(hover: none)').matches;
			// DevTools tablet-landskab (Om mig CSS) kan have fine pointer — stadig finger-zoner.
			const tabletLandscapeDevtools =
				w >= 1025 && w <= 1420 && h >= 600 && h <= 1080 &&
				(window.matchMedia('(orientation: landscape)').matches || w > h);
			return touch || tabletLandscapeDevtools;
		} catch {
			return false;
		}
	}
	function mskSizePaperHandles() {
		const phoneNoPeel = mskIsPhoneMenuNavOnly();
		const tablet = mskIsTabletPaperDrag();
		const finger = mskIsFingerTablet();
		document.querySelectorAll('.page-turn-handle').forEach((h) => {
			if (phoneNoPeel) {
				h.style.display = 'none';
				h.style.pointerEvents = 'none';
				h.style.width = '0';
				h.style.height = '0';
				h.setAttribute('aria-hidden', 'true');
				h.classList.remove('msk-paper-edge');
				return;
			}
			h.style.display = '';
			h.style.pointerEvents = '';
			if (!h._mskLinkGuard) {
				h._mskLinkGuard = true;
				h.addEventListener('pointerdown', (e) => {
					if (!e) return;
					/* MENU/burger under handle: stop peel, send klik videre */
					if (typeof mskPointerHitsNavChrome === 'function' && mskPointerHitsNavChrome(e)) {
						try { e.stopPropagation(); } catch (_) {}
						try { e.stopImmediatePropagation(); } catch (_) {}
						const btn = document.querySelector('.nav-toggle');
						if (btn) {
							const x0 = e.clientX;
							const y0 = e.clientY;
							const onUp = (ev) => {
								window.removeEventListener('pointerup', onUp, true);
								window.removeEventListener('pointercancel', onUp, true);
								const dx = ((ev && ev.clientX) || 0) - x0;
								const dy = ((ev && ev.clientY) || 0) - y0;
								if (Math.hypot(dx, dy) > 22) return;
								try { btn.click(); } catch (_) {}
							};
							window.addEventListener('pointerup', onUp, true);
							window.addEventListener('pointercancel', onUp, true);
						}
						return;
					}
					const all = document.querySelectorAll('.page-turn-handle');
					all.forEach((el) => { el.style.pointerEvents = 'none'; });
					const under = document.elementFromPoint(e.clientX, e.clientY);
					all.forEach((el) => { el.style.pointerEvents = ''; });
					const link = under && under.closest && under.closest('a, button');
					if (!link) return;
					const x0 = e.clientX;
					const y0 = e.clientY;
					const onUp = (ev) => {
						window.removeEventListener('pointerup', onUp, true);
						window.removeEventListener('pointercancel', onUp, true);
						const dx = ((ev && ev.clientX) || 0) - x0;
						const dy = ((ev && ev.clientY) || 0) - y0;
						if (Math.hypot(dx, dy) > 22) return;
						try { link.click(); } catch (err) {}
					};
					window.addEventListener('pointerup', onUp, true);
					window.addEventListener('pointercancel', onUp, true);
				}, true);
			}
			if (!tablet) {
				h.classList.remove('msk-paper-edge');
				h.style.top = '';
				h.style.bottom = '';
				h.style.height = '';
				h.style.width = '';
				h.style.left = '';
				h.style.right = '';
				h.style.clipPath = '';
				return;
			}
			h.classList.add('msk-paper-edge');
			h.style.touchAction = 'none';
			h.style.clipPath = '';
			const viewW = window.innerWidth || 1200;
			let w = Math.max(108, Math.min(190, Math.round(viewW * 0.15)));
			h.style.left = '';
			h.style.right = '';
			h.style.top = '56px';
			h.style.bottom = 'auto';
			h.style.height = 'calc(100% - 64px)';
			if (finger) {
				// Bredere sidekant så papirets venstre/højre kant kan trækkes (ikke kun 120px-stribe).
				const side = Math.max(168, Math.min(240, Math.round(viewW * 0.14)));
				const foot = 210;
				const corner = 380;
				h.style.top = '0px';
				h.style.height = '100%';
				h.style.width = '50vw';
			if (h.classList.contains('page-turn-handle--left')) {
				h.style.left = '0px';
				h.style.right = 'auto';
				h.style.clipPath = 'polygon(0 0, ' + corner + 'px 0, ' + corner + 'px ' + corner + 'px, ' + side + 'px ' + corner + 'px, ' + side + 'px calc(100% - ' + corner + 'px), ' + corner + 'px calc(100% - ' + corner + 'px), ' + corner + 'px calc(100% - ' + foot + 'px), 100% calc(100% - ' + foot + 'px), 100% 100%, 0 100%)';
				} else if (h.classList.contains('page-turn-handle--right')) {
					h.style.right = '0px';
					h.style.left = 'auto';
					h.style.clipPath = 'polygon(calc(100% - ' + corner + 'px) 0, 100% 0, 100% 100%, 0 100%, 0 calc(100% - ' + foot + 'px), calc(100% - ' + corner + 'px) calc(100% - ' + foot + 'px), calc(100% - ' + corner + 'px) calc(100% - ' + corner + 'px), calc(100% - ' + side + 'px) calc(100% - ' + corner + 'px), calc(100% - ' + side + 'px) ' + corner + 'px, calc(100% - ' + corner + 'px) ' + corner + 'px)';
				}
			} else {
				h.style.width = w + 'px';
				const corner = Math.max(w, Math.round(Math.hypot(viewW, window.innerHeight || 800) / 6.5));
				h.style.top = '0px';
				h.style.height = '100%';
				h.style.width = corner + 'px';
				if (h.classList.contains('page-turn-handle--left')) {
					h.style.left = '0px';
					h.style.right = 'auto';
					h.style.clipPath = 'polygon(0 0, ' + corner + 'px 0, ' + corner + 'px ' + corner + 'px, ' + w + 'px ' + corner + 'px, ' + w + 'px calc(100% - ' + corner + 'px), ' + corner + 'px calc(100% - ' + corner + 'px), ' + corner + 'px 100%, 0 100%)';
				} else if (h.classList.contains('page-turn-handle--right')) {
					h.style.right = '0px';
					h.style.left = 'auto';
					h.style.clipPath = 'polygon(calc(100% - ' + corner + 'px) 0, 100% 0, 100% 100%, calc(100% - ' + corner + 'px) 100%, calc(100% - ' + corner + 'px) calc(100% - ' + corner + 'px), calc(100% - ' + w + 'px) calc(100% - ' + corner + 'px), calc(100% - ' + w + 'px) ' + corner + 'px, calc(100% - ' + corner + 'px) ' + corner + 'px)';
				}
			}
			/* Burger synlig (phone LS m.m.): frihold MENU — peel starter under menu-zonen */
			try {
				const cut = typeof mskNavMenuPeelCutTopPx === 'function' ? mskNavMenuPeelCutTopPx() : 0;
				if (cut > 0 && h.classList.contains('page-turn-handle--left')) {
					h.style.top = cut + 'px';
					h.style.height = 'calc(100% - ' + cut + 'px)';
				}
			} catch (_) {}
		});
	}
	window.addEventListener('resize', () => { try { mskSizePaperHandles(); } catch {} });
	function mskPaperNotePointer(flipEl, ev) {
		if (!flipEl || !ev) return;
		if (flipEl._mskPaperCornerY == null && ev.pointerType) {
			flipEl._mskPaperTouch = ev.pointerType === 'touch';
		}
		if (ev.type === 'pointerdown' && typeof ev.clientX === 'number') {
			flipEl._mskPaperGrabX = ev.clientX;
			flipEl._mskPaperGrabY = ev.clientY;
		}
		const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
		const x = ev.clientX;
		const y = ev.clientY;
		if (typeof flipEl._mskPaperTx === 'number') {
			const dt = Math.max(8, now - (flipEl._mskPaperTt || now));
			const vx = (x - flipEl._mskPaperTx) / dt;
			flipEl._mskPaperFlick = vx;
			const inst = Math.max(0, Math.min(1, Math.abs(vx) / 1.45));
			flipEl._mskPaperSpeed = (flipEl._mskPaperSpeed || 0) * 0.62 + inst * 0.38;
		}
		flipEl._mskPaperTx = x;
		flipEl._mskPaperTy = y;
		flipEl._mskPaperTt = now;
	}
	function mskPaperUniqPts(pts) {
		const out = [];
		pts.forEach((p) => {
			if (!out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1.5)) out.push(p);
		});
		return out;
	}
	function mskPaperSortPoly(pts) {
		let cx = 0;
		let cy = 0;
		pts.forEach((p) => { cx += p.x; cy += p.y; });
		cx /= pts.length || 1;
		cy /= pts.length || 1;
		return pts.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
	}
	function mskPaperSlab(poly, mx, my, ux, uy, d0, d1) {
		function dist(p) { return (p.x - mx) * ux + (p.y - my) * uy; }
		function clip(pts, inside, edge) {
			const out = [];
			for (let i = 0; i < pts.length; i++) {
				const A = pts[i];
				const B = pts[(i + 1) % pts.length];
				const da = dist(A);
				const db = dist(B);
				const ina = inside(da);
				const inb = inside(db);
				const cut = () => {
					const t = (edge - da) / ((db - da) || 1e-6);
					return { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t };
				};
				if (ina && inb) out.push(B);
				else if (ina && !inb) out.push(cut());
				else if (!ina && inb) { out.push(cut()); out.push(B); }
			}
			return out;
		}
		let pts = poly.slice();
		pts = clip(pts, (d) => d >= d0 - 0.5, d0);
		pts = clip(pts, (d) => d <= d1 + 0.5, d1);
		return pts;
	}
	function mskPaperPolyCss(pts) {
		if (!pts || pts.length < 3) return 'polygon(0px 0px, 0px 0px, 0px 0px)';
		return 'polygon(' + pts.map((p) => p.x.toFixed(1) + 'px ' + p.y.toFixed(1) + 'px').join(', ') + ')';
	}
	function mskPaperSide(ax, ay, bx, by, px, py) {
		return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
	}
	// Corner peel, like a finger lifting one corner of a real page.
	// The crease is the perpendicular bisector between the corner and where
	// that corner is being pulled. The rest of the sheet stays flat.
	function mskPaperCornerGeom(W, H, p, grab, dir) {
		const pp = Math.max(0, Math.min(1, p));
		const g = Math.max(0.04, Math.min(0.96, grab == null ? 0.5 : grab));
		// 0 when the finger is mid-edge, 1 when it is a corner.
		const corner = Math.abs(g - 0.5) * 2;
		const peel = Math.min(1, pp / (0.3 + corner * 0.18));
		const swing = Math.min(1, pp * (0.92 + (1 - corner) * 0.08));
		const fold = peel * (1 - Math.max(0, (pp - 0.7) / 0.3)) * (34 + corner * 64);
		let oy = H * g;
		if (g > 0.94) oy = H;
		else if (g < 0.06) oy = 0;
		const ox = dir < 0 ? W : 0;
		const reach = Math.min(0.9, (0.14 + (1 - corner) * 0.24) + peel * (0.4 + (1 - corner) * 0.24));
		const tx = dir < 0 ? W * (1 - reach) : W * reach;
		const lift = 0.03 + corner * 0.46;
		const ty = oy + (oy >= H * 0.5 ? -1 : 1) * H * peel * lift;
		const dx = tx - ox;
		const dy = ty - oy;
		const len = Math.hypot(dx, dy);
		if (len < 12 || W < 20 || H < 20) return { peel: 0, swing: swing, fold: 0, flat: null, flap: null };
		const mx = (ox + tx) / 2;
		const my = (oy + ty) / 2;
		const px = -dy / len;
		const py = dx / len;
		const hits = [];
		function addEdge(x1, y1, x2, y2) {
			const ex = x2 - x1;
			const ey = y2 - y1;
			const det = px * ey - py * ex;
			if (Math.abs(det) < 1e-5) return;
			const qx = x1 - mx;
			const qy = y1 - my;
			const s = (qx * ey - qy * ex) / det;
			const t = (qx * py - qy * px) / det;
			if (t >= -0.02 && t <= 1.02) {
				hits.push({
					x: Math.max(0, Math.min(W, mx + px * s)),
					y: Math.max(0, Math.min(H, my + py * s))
				});
			}
		}
		addEdge(0, 0, W, 0);
		addEdge(W, 0, W, H);
		addEdge(W, H, 0, H);
		addEdge(0, H, 0, 0);
		const seam = mskPaperUniqPts(hits).slice(0, 2);
		if (seam.length < 2) return { peel: 0, swing: swing, fold: 0, flat: null, flap: null };
		const sideO = mskPaperSide(mx, my, mx + px, my + py, ox, oy);
		const flap = seam.slice();
		const flat = seam.slice();
		[[0, 0], [W, 0], [W, H], [0, H]].forEach((c) => {
			const s = mskPaperSide(mx, my, mx + px, my + py, c[0], c[1]);
			if (Math.abs(s) < 2) {
				flap.push({ x: c[0], y: c[1] });
				flat.push({ x: c[0], y: c[1] });
			} else if (s * sideO > 0) flap.push({ x: c[0], y: c[1] });
			else flat.push({ x: c[0], y: c[1] });
		});
		const ang = Math.atan2(seam[1].y - seam[0].y, seam[1].x - seam[0].x) * 180 / Math.PI;
		return {
			peel: peel,
			swing: swing,
			fold: fold,
			mx: mx,
			my: my,
			ox: ox,
			oy: oy,
			ang: ang,
			flat: mskPaperSortPoly(mskPaperUniqPts(flat)),
			flap: mskPaperSortPoly(mskPaperUniqPts(flap)),
			seam: seam
		};
	}
	function mskPaperAdoptedCSS(doc) {
		if (window.__mskPaperAdopted) return window.__mskPaperAdopted;
		let css = '';
		try {
			for (const sheet of doc.styleSheets) {
				let rules;
				try { rules = sheet.cssRules; } catch { continue; }
				if (!rules) continue;
				const base = sheet.href || doc.baseURI || window.location.href;
				for (const rule of rules) {
					let text = rule.cssText || '';
					text = text.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/g, (m, q, u) => {
						const raw = (u || '').trim();
						if (!raw || raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('#') || /^[a-z]+:/i.test(raw) || raw.startsWith('/')) return m;
						try { return 'url(' + q + new URL(raw, base).href + q + ')'; } catch { return m; }
					});
					css += text + '\n';
				}
			}
		} catch {}
		css = css.replace(/\bhtml\b/g, '.msk-sheet-root').replace(/\bbody\b/g, '.msk-sheet-body');
		try {
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(css);
			window.__mskPaperAdopted = sheet;
			return sheet;
		} catch {
			window.__mskPaperAdopted = css;
			return css;
		}
	}
	function mskPaperProto(doc) {
		if (!doc || !doc.body || doc._mskPaperProto) return doc && doc._mskPaperProto;
		const root = document.createElement('div');
		root.className = 'msk-sheet-root ' + (doc.documentElement.className || '');
		try { root.style.cssText = doc.documentElement.style.cssText || ''; } catch {}
		root.style.position = 'absolute';
		root.style.top = '0';
		root.style.margin = '0';
		root.style.overflow = 'hidden';
		root.style.pointerEvents = 'none';
		root.style.background = '#f5f5f0';
		const body = document.createElement('div');
		body.className = 'msk-sheet-body ' + (doc.body.className || '');
		try { body.style.cssText = doc.body.style.cssText || ''; } catch {}
		body.style.margin = '0';
		body.style.pointerEvents = 'none';
		const clone = doc.body.cloneNode(true);
		clone.querySelectorAll('script, iframe, link, .navbar, .edge-nav, .page-turn-handle, .corner-fold-hints, [class*="-transition"], .msk-paper-mesh').forEach((n) => {
			try { n.remove(); } catch {}
		});
		clone.querySelectorAll('canvas').forEach((c) => {
			try {
				const img = document.createElement('img');
				img.src = c.toDataURL('image/png');
				img.className = c.className;
				img.setAttribute('style', c.getAttribute('style') || '');
				c.replaceWith(img);
			} catch {
				try { c.remove(); } catch {}
			}
		});
		while (clone.firstChild) body.appendChild(clone.firstChild);
		root.appendChild(body);
		doc._mskPaperProto = root;
		return root;
	}
	function mskPaperMountSheet(parent, doc, shiftPx, pageW, pageH, shiftY) {
		const proto = mskPaperProto(doc);
		if (!proto) return false;
		const host = document.createElement('div');
		host.className = 'msk-paper-sheet';
		host.setAttribute('aria-hidden', 'true');
		host.style.position = 'absolute';
		host.style.inset = '0';
		host.style.pointerEvents = 'none';
		host.style.overflow = 'visible';
		const shadow = host.attachShadow({ mode: 'open' });
		const adopted = mskPaperAdoptedCSS(doc);
		if (adopted && typeof adopted.replaceSync !== 'function') {
			const style = document.createElement('style');
			style.textContent = adopted;
			shadow.appendChild(style);
		} else if (adopted) {
			try { shadow.adoptedStyleSheets = [adopted]; } catch {}
		}
		const inner = proto.cloneNode(true);
		const wpx = pageW + 'px';
		const hpx = pageH + 'px';
		inner.style.setProperty('position', 'absolute', 'important');
		inner.style.setProperty('left', shiftPx + 'px', 'important');
		inner.style.setProperty('top', (shiftY || 0) + 'px', 'important');
		inner.style.setProperty('width', wpx, 'important');
		inner.style.setProperty('height', hpx, 'important');
		inner.style.setProperty('min-width', wpx, 'important');
		inner.style.setProperty('max-width', 'none', 'important');
		inner.style.setProperty('margin', '0', 'important');
		inner.style.setProperty('transform', 'none', 'important');
		const sheetBody = inner.querySelector('.msk-sheet-body');
		if (sheetBody) {
			sheetBody.style.setProperty('width', wpx, 'important');
			sheetBody.style.setProperty('min-width', wpx, 'important');
			sheetBody.style.setProperty('max-width', 'none', 'important');
			sheetBody.style.setProperty('height', hpx, 'important');
			sheetBody.style.setProperty('min-height', hpx, 'important');
			sheetBody.style.setProperty('margin', '0', 'important');
			sheetBody.style.setProperty('overflow', 'hidden', 'important');
		}
		shadow.appendChild(inner);
		parent.appendChild(host);
		return true;
	}
	function mskPaperPrepFrame(fr) {
		try {
			const doc = fr && fr.contentDocument;
			if (!doc || !doc.documentElement) return;
			doc.documentElement.classList.add('transition-preview', 'home-preview', 'home-preview-reveal');
		} catch {}
	}
	function mskPaperFrameReady(fr) {
		try {
			const doc = fr && fr.contentDocument;
			if (!doc || !doc.body || doc.readyState === 'loading') return false;
			const mind = doc.querySelector('.brainstorm-container');
			if (mind && !mind.classList.contains('preview-ready')) return false;
			return doc.body.childElementCount > 0;
		} catch {
			return false;
		}
	}
	function mskPaperSoftAmount(t, p, grab, speed01) {
		const tt = Math.max(0, Math.min(1, t));
		const pp = Math.max(0, Math.min(1, p));
		const speed = Math.max(0, Math.min(1, speed01 || 0));
		const corner = Math.abs((grab == null ? 0.5 : grab) - 0.5) * 2;
		const edge = pp < 0.05 ? (pp * pp) / 0.05 : pp;
		const spine = pp < 0.58
			? Math.pow(pp / 0.58, 1.7) * 0.34
			: 0.34 + ((pp - 0.58) / 0.42) * 0.66;
		const along = Math.pow(tt, 1.05 + (1 - speed) * 1.05 + corner * 0.35);
		let amount = spine * (1 - along) + edge * along;
		if (pp > 0.5) {
			const k = (pp - 0.5) / 0.5;
			const settle = k * k * (3 - 2 * k);
			amount = amount * (1 - settle) + pp * settle;
		}
		return Math.max(0, Math.min(1, amount));
	}
	function mskEnsurePaperMesh(flipEl, dir) {
		if (!flipEl || flipEl.querySelector(':scope > .msk-paper-mesh')) return;
		const front = flipEl.querySelector('[class*="flip-face--front"]');
		const frames = front ? Array.from(front.querySelectorAll('iframe')) : [];
		let srcFrame = frames.find((fr) => {
			try {
				const cs = getComputedStyle(fr);
				return cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
			} catch { return false; }
		}) || frames[0] || flipEl.querySelector('iframe');
		if (!srcFrame || !mskPaperFrameReady(srcFrame)) return;
		const backFace = flipEl.querySelector('[class*="flip-face--back"]');
		const destFrame = backFace ? backFace.querySelector('iframe') : null;
		if (destFrame && !mskPaperFrameReady(destFrame)) return;
		let srcLeft = 0;
		let srcWidth = '100vw';
		let destLeft = 0;
		let destWidth = '100vw';
		try {
			const flipR = flipEl.getBoundingClientRect();
			const srcR = srcFrame.getBoundingClientRect();
			srcLeft = srcR.left - flipR.left;
			if (srcR.width > 20) srcWidth = Math.round(srcR.width) + 'px';
			if (destFrame) {
				const cs = getComputedStyle(destFrame);
				const left = parseFloat(cs.left);
				destLeft = Number.isFinite(left) ? left : 0;
				destWidth = cs.width || srcWidth;
			}
		} catch {}
		mskPaperPrepFrame(srcFrame);
		if (destFrame) mskPaperPrepFrame(destFrame);
		const srcDoc = srcFrame.contentDocument;
		const destDoc = destFrame ? destFrame.contentDocument : null;
		if (!srcDoc || !srcDoc.body || !srcDoc.body.firstElementChild) return;
		try { delete srcDoc._mskPaperProto; } catch {}
		try { if (destDoc) delete destDoc._mskPaperProto; } catch {}
		let pageW = 0;
		let pageH = 0;
		try {
			const flipR = flipEl.getBoundingClientRect();
			const srcR = srcFrame.getBoundingClientRect();
			srcLeft = srcR.left - flipR.left;
			pageW = Math.round(Math.max(srcR.width || 0, srcDoc.documentElement.clientWidth || 0));
			pageH = Math.round(Math.max(srcR.height || 0, srcDoc.documentElement.clientHeight || 0, flipEl.clientHeight || 0));
			if (destFrame) {
				const cs = getComputedStyle(destFrame);
				const left = parseFloat(cs.left);
				destLeft = Number.isFinite(left) ? left : 0;
			}
		} catch {}
		if (pageW < 40) pageW = Math.round(window.innerWidth || 0);
		if (pageH < 40) pageH = Math.round(window.innerHeight || 0);
		const mesh = document.createElement('div');
		mesh.className = 'msk-paper-mesh';
		mesh.setAttribute('aria-hidden', 'true');
		mesh.style.overflow = 'visible';
		mesh.style.background = 'transparent';
		mesh.style.transform = 'none';
		const hasBack = !!(destDoc && destDoc.body && destDoc.body.firstElementChild);
		const sheetCss = 'position:absolute;inset:0;overflow:hidden;background:#f5f5f0;';
		const bendBack = document.createElement('div');
		bendBack.style.cssText = sheetCss + 'z-index:1;';
		let mounted = 0;
		if (hasBack && mskPaperMountSheet(bendBack, destDoc, destLeft, pageW, pageH)) mounted += 1;
		const bendFront = document.createElement('div');
		bendFront.style.cssText = sheetCss + 'z-index:2;';
		if (mskPaperMountSheet(bendFront, srcDoc, srcLeft, pageW, pageH)) mounted += 1;
		const flap = document.createElement('div');
		flap.style.cssText = sheetCss + 'z-index:3;transform-origin:0 0;display:none;';
		if (mskPaperMountSheet(flap, srcDoc, srcLeft, pageW, pageH)) mounted += 1;
		const flapSheet = flap.querySelector('.msk-paper-sheet');
		if (flapSheet) flapSheet.style.opacity = '0.38';
		const shade = document.createElement('div');
		shade.style.cssText = 'position:absolute;left:0;top:0;width:0;height:36px;z-index:4;pointer-events:none;display:none;transform-origin:0 50%;background:linear-gradient(to bottom, rgba(40,24,8,0.22), rgba(40,24,8,0));';
		if (!mounted) return;
		mesh.appendChild(bendBack);
		mesh.appendChild(bendFront);
		mesh.appendChild(flap);
		mesh.appendChild(shade);
		mesh._mskCurl = { front: bendFront, back: bendBack, flap: flap, shade: shade };
		flipEl.appendChild(mesh);
		mesh.querySelectorAll('.msk-paper-sheet').forEach((host) => {
			const inner = host.shadowRoot && host.shadowRoot.querySelector('.msk-sheet-root');
			if (!inner) return;
			inner.querySelectorAll('*').forEach((el) => {
				try {
					if (getComputedStyle(el).position === 'fixed') el.style.setProperty('position', 'absolute', 'important');
				} catch {}
			});
		});
		flipEl._mskPaperFaces = Array.from(flipEl.querySelectorAll('[class*="flip-face"], [class*="flip-backface"]'));
		flipEl._mskPaperFaces.forEach((el) => { el.style.visibility = 'hidden'; });
	}
	// The update line is position:fixed in every page. Inside a mirrored sheet it
	// lands in the lifted corner. Strip it from every frame that belongs to the turn.
	function mskStripBuildStamp(frame) {
		if (!frame) return;
		const scrub = () => {
			try {
				const doc = frame.contentDocument;
				if (!doc || !doc.documentElement) return;
				doc.querySelectorAll('.msk-build-stamp').forEach((el) => { el.remove(); });
				if (!doc.getElementById('msk-no-stamp')) {
					const s = doc.createElement('style');
					s.id = 'msk-no-stamp';
					s.textContent = '.msk-build-stamp{display:none!important;visibility:hidden!important}';
					(doc.head || doc.documentElement).appendChild(s);
				}
			} catch {}
		};
		scrub();
		if (!frame._mskStampHook) {
			frame._mskStampHook = true;
			frame.addEventListener('load', scrub);
		}
	}
	// file:// cannot read iframe documents, so the curl uses the iframes already on the page.
	function mskEnsureLiveCurl(flipEl) {
		if (!flipEl) return null;
		if (flipEl._mskLiveCurl) return flipEl._mskLiveCurl;
		const front = flipEl.querySelector('[class*="flip-face--front"]');
		if (!front) return null;
		const back = flipEl.querySelector('[class*="flip-face--back"]');
		const frames = Array.from(front.querySelectorAll('iframe'));
		const held = frames.find((fr) => {
			try {
				const cs = getComputedStyle(fr);
				return cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
			} catch { return false; }
		}) || frames[0] || null;
		const backFrame = (back && back.querySelector('iframe')) || held;
		// Bagsiden er den anden side af arket — den iframe menuen allerede har som bagside.
		const flapFrame = backFrame;
		const flap = document.createElement('div');
		flap.setAttribute('aria-hidden', 'true');
		flap.style.cssText = 'position:absolute;inset:0;z-index:7;overflow:visible;pointer-events:none;transform-origin:0 0;display:none;background:#f5f5f0;backface-visibility:visible;-webkit-backface-visibility:visible;';
		if (flapFrame) {
			const clone = document.createElement('iframe');
			// Kontakt -> Om mig's back iframe is the CV half, the right 50% of Om mig.
			const contactAboutBack = flapFrame.className.indexOf('contact-about-turn__flip-back') !== -1;
			clone.className = contactAboutBack
				? flapFrame.className.replace(/\s*contact-about-turn__flip-back\b/g, '')
				: flapFrame.className;
			clone.title = '';
			clone.setAttribute('aria-hidden', 'true');
			clone.tabIndex = -1;
			clone.style.pointerEvents = 'none';
			clone.style.setProperty('opacity', '1', 'important');
			clone.style.setProperty('visibility', 'visible', 'important');
			clone.style.setProperty('display', 'block', 'important');
			clone.style.setProperty('transform', 'none', 'important');
			clone.style.setProperty('backface-visibility', 'visible', 'important');
			clone.style.setProperty('-webkit-backface-visibility', 'visible', 'important');
			if (flapFrame.className.indexOf('right') !== -1) {
				let portraitSinglePage = false;
				try {
					portraitSinglePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' &&
						mskIsTabletPortraitSinglePage());
				} catch (_) {}
				clone.style.setProperty('left', portraitSinglePage ? '0px' : '-50vw', 'important');
				clone.style.setProperty('width', '100vw', 'important');
			}
			clone.src = flapFrame.getAttribute('src') || flapFrame.src;
			flap.appendChild(clone);
			mskStripBuildStamp(clone);
		}
		const shade = document.createElement('div');
		shade.setAttribute('aria-hidden', 'true');
		shade.style.cssText = 'position:absolute;left:0;top:0;width:0;height:42px;z-index:8;pointer-events:none;display:none;transform-origin:0 50%;background:linear-gradient(to bottom, rgba(40,24,8,0.28), rgba(40,24,8,0));';
		flipEl.appendChild(flap);
		flipEl.appendChild(shade);
		const live = { front: front, back: back, flap: flap, shade: shade, held: held, live: true };
		flipEl._mskLiveCurl = live;
		return live;
	}
	// The sheet can fold across the gutter, but the spine stays glued.
	// Sideways travel follows the finger. Only the upward lift is eased back.
	function mskGlueSpine(cornerX, cornerY, fx, fy, W, H, dir, slack) {
		const spineX = dir < 0 ? 0 : W;
		const spine = [[spineX, 0], [spineX, H]];
		const limit = (typeof slack === 'number') ? slack : -0.4;
		function attached(x, y) {
			const dx = x - cornerX;
			const dy = y - cornerY;
			const len = Math.hypot(dx, dy);
			if (len < 8) return true;
			const nx = dx / len;
			const ny = dy / len;
			const mx = (cornerX + x) / 2;
			const my = (cornerY + y) / 2;
			for (let i = 0; i < spine.length; i++) {
				const s = (spine[i][0] - mx) * nx + (spine[i][1] - my) * ny;
				if (s < limit) return false;
			}
			return true;
		}
		if (attached(fx, fy)) return { fx: fx, fy: fy };
		if (attached(fx, cornerY)) {
			let lo = 0;
			let hi = 1;
			for (let i = 0; i < 18; i++) {
				const mid = (lo + hi) * 0.5;
				const y = cornerY + (fy - cornerY) * mid;
				if (attached(fx, y)) lo = mid;
				else hi = mid;
			}
			return { fx: fx, fy: cornerY + (fy - cornerY) * lo };
		}
		let lo = 0;
		let hi = 1;
		for (let i = 0; i < 18; i++) {
			const mid = (lo + hi) * 0.5;
			const x = cornerX + (fx - cornerX) * mid;
			const y = cornerY + (fy - cornerY) * mid;
			if (attached(x, y)) lo = mid;
			else hi = mid;
		}
		return {
			fx: cornerX + (fx - cornerX) * lo,
			fy: cornerY + (fy - cornerY) * lo
		};
	}
	function mskPaintPaperDrag(flipEl, progress, sign, sync) {
		/* Telefon MENU auto-bladre: tillad paper-paint selvom kant-træk er slået fra. */
		if ((!mskIsTabletPaperDrag() && !(flipEl && flipEl._mskPhoneMenuPaper)) || !flipEl || flipEl._mskPaperSettling) return false;
		flipEl.style.animation = 'none';
		flipEl.style.transition = 'none';
		if (!sync) {
			flipEl._mskPaperQueued = { progress: progress, sign: sign };
			if (!flipEl._mskPaperPaintRaf) {
				flipEl._mskPaperPaintRaf = requestAnimationFrame(() => {
					flipEl._mskPaperPaintRaf = 0;
					const queued = flipEl._mskPaperQueued;
					if (!queued || flipEl._mskPaperSettling || !flipEl.isConnected) return;
					mskPaintPaperDrag(flipEl, queued.progress, queued.sign, true);
				});
			}
			return true;
		}
		const p = Math.max(0, Math.min(1, Number(progress) || 0));
		const dir = sign < 0 ? -1 : 1;
		const curl = mskEnsureLiveCurl(flipEl);
		try {
			if (curl && curl.flap) mskStripBuildStamp(curl.flap.querySelector('iframe'));
			const turnHost = flipEl.parentElement;
			if (turnHost) turnHost.querySelectorAll('iframe').forEach(mskStripBuildStamp);
		} catch {}
		if (flipEl.classList.contains('about-projects-turn__flip')) {
			flipEl.classList.add('msk-paper-curl');
			// Under-left (Projekter) sættes efter peel-geometri er kendt — se nedenfor.
		}
		if (
			flipEl.classList.contains('about-contact-turn__flip') ||
			flipEl.classList.contains('contact-about-turn__flip') ||
			flipEl.classList.contains('about-projects-turn__flip') ||
			flipEl.classList.contains('projects-about-turn__flip') ||
			flipEl.classList.contains('about-biocv-turn__flip')
		) {
			try {
				mskApplyAboutContactPortraitFullPage(
					(flipEl.closest && (flipEl.closest('.about-projects-transition') ||
						flipEl.closest('.projects-about-transition') ||
						flipEl.closest('.about-contact-transition') ||
						flipEl.closest('.contact-about-transition'))) ||
					flipEl.parentElement ||
					flipEl
				);
			} catch (_) {}
		}
		if (flipEl.classList.contains('projects-about-turn__flip')) {
			const turn = flipEl.parentElement;
			const underRight = turn && turn.querySelector('.projects-about-under--right');
			const underAbout = turn && turn.querySelector('.projects-about-under--right .projects-about-under-frame--about');
			const underProjects = turn && turn.querySelector('.projects-about-under--right .projects-about-under-frame--projects');
			// The opening on the right is CV and udmærkelser. The sheet being turned is the left page.
			// Tablet portræt = single page: fuld bredde (ikke højre halvdel / -50vw).
			let portraitSinglePage = false;
			try {
				portraitSinglePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' &&
					mskIsTabletPortraitSinglePage());
			} catch (_) {}
			if (portraitSinglePage && underRight) {
				/* Reveal-hullet er under--right — må ikke være skjult (50/50). */
				underRight.style.setProperty('opacity', '1', 'important');
				underRight.style.setProperty('pointer-events', 'none', 'important');
				underRight.style.setProperty('left', '0px', 'important');
				underRight.style.setProperty('width', '100vw', 'important');
				underRight.style.setProperty('z-index', '2', 'important');
			}
			if (underAbout) {
				underAbout.style.setProperty('left', portraitSinglePage ? '0px' : '-50vw', 'important');
				underAbout.style.setProperty('width', '100vw', 'important');
				underAbout.style.setProperty('display', p > 0 ? 'block' : 'none', 'important');
				underAbout.style.setProperty('opacity', '1', 'important');
				underAbout.style.setProperty('visibility', 'visible', 'important');
			}
			if (underProjects) underProjects.style.setProperty('display', p > 0 ? 'none' : 'block', 'important');
			let desktopFine = false;
			try {
				desktopFine = !!(window.matchMedia && window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches);
			} catch {}
			if (desktopFine && p > 0 && turn) {
				const leftHost = turn.querySelector('.projects-about-under--left');
				let leftAbout = leftHost && leftHost.querySelector('.projects-about-under-frame--about');
				if (leftHost && !leftAbout && underAbout) {
					leftAbout = document.createElement('iframe');
					leftAbout.className = 'projects-about-frame projects-about-frame--left projects-about-under-frame projects-about-under-frame--about';
					leftAbout.setAttribute('aria-hidden', 'true');
					leftAbout.tabIndex = -1;
					leftAbout.style.pointerEvents = 'none';
					leftAbout.src = underAbout.getAttribute('src') || underAbout.src;
					leftHost.appendChild(leftAbout);
				}
				if (flipEl._mskPaperAnim && p >= 0.5) {
					const leftProjects = leftHost && leftHost.querySelector('.projects-about-under-frame--projects');
					if (leftAbout) {
						leftAbout.style.setProperty('display', 'block', 'important');
						leftAbout.style.setProperty('opacity', '1', 'important');
					}
					if (leftProjects) leftProjects.style.setProperty('display', 'none', 'important');
				}
			}
		}
		flipEl.style.transform = 'none';
		flipEl.style.transformStyle = 'flat';
		flipEl.style.overflow = 'visible';
		flipEl.style.background = 'transparent';
		const host = flipEl.parentElement;
		if (host) host.style.overflow = 'hidden';
		/* One-page (phone LS): tving fuld flade FØR W/H — ellers peeles kun 50vw og “stopper ved polaroid” */
		let singlePagePaint = false;
		try {
			singlePagePaint = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
		} catch (_) {}
		if (
			singlePagePaint &&
			(flipEl.classList.contains('about-contact-turn__flip') ||
				flipEl.classList.contains('contact-about-turn__flip') ||
				flipEl.classList.contains('about-projects-turn__flip') ||
				flipEl.classList.contains('projects-about-turn__flip'))
		) {
			try {
				const ov =
					(flipEl.closest &&
						(flipEl.closest('.about-contact-transition') ||
							flipEl.closest('.contact-about-transition') ||
							flipEl.closest('.about-projects-transition') ||
							flipEl.closest('.projects-about-transition'))) ||
					host;
				mskApplyAboutContactPortraitFullPage(ov);
			} catch (_) {}
			try {
				flipEl.style.setProperty('left', '0px', 'important');
				flipEl.style.setProperty('top', '0px', 'important');
				flipEl.style.setProperty('width', '100vw', 'important');
				flipEl.style.setProperty('min-width', '100vw', 'important');
				flipEl.style.setProperty('height', '100%', 'important');
				flipEl.style.setProperty('min-height', '100%', 'important');
			} catch (_) {}
		}
		if (!curl) {
			flipEl.style.transform = 'rotateY(' + (dir * 180 * p).toFixed(2) + 'deg)';
			flipEl._mskPaperP = p;
			flipEl._mskPaperSign = dir;
			return true;
		}
		const W = Math.max(
			1,
			flipEl.offsetWidth || 0,
			(singlePagePaint && (window.innerWidth || 0)) || 0
		);
		const H = Math.max(
			1,
			flipEl.offsetHeight || 0,
			(singlePagePaint && (window.innerHeight || 0)) || 0
		);
		const box = flipEl.getBoundingClientRect();
		const py = (typeof flipEl._mskPaperTy === 'number') ? flipEl._mskPaperTy - box.top : H * 0.9;
		const cornerX = dir < 0 ? W : 0;
		if (flipEl._mskPaperCornerY == null) {
			const sy = Math.max(0, Math.min(H, py));
			const grabX = (typeof flipEl._mskPaperGrabX === 'number') ? flipEl._mskPaperGrabX : flipEl._mskPaperTx;
			const grabY = (typeof flipEl._mskPaperGrabY === 'number') ? flipEl._mskPaperGrabY : flipEl._mskPaperTy;
			const gx = (typeof grabX === 'number') ? grabX - box.left : 0;
			const gy = (typeof grabY === 'number') ? Math.max(0, Math.min(H, grabY - box.top)) : sy;
			const reach = mskIsFingerTablet() ? 380 : (Math.hypot(W, H) / 6.5);
			const fromOuter = dir < 0 ? (W - gx) : gx;
			const fromTop = gy;
			const fromBot = H - gy;
			const cornerGrab = fromOuter <= reach && (fromTop <= reach || fromBot <= reach);
			/*
			 * Kontakt one-page (+ phone LS Om mig→Kontakt): altid hjørne-bladre.
			 * Kant-træk midt på højre side limer peelen for tidligt (stopper “ved polaroid”).
			 */
			let forceCorner = flipEl.classList.contains('contact-about-turn__flip');
			if (
				!forceCorner &&
				(flipEl.classList.contains('about-contact-turn__flip') ||
					flipEl.classList.contains('about-projects-turn__flip') ||
					flipEl.classList.contains('projects-about-turn__flip'))
			) {
				try {
					forceCorner = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
				} catch (_) {}
			}
			flipEl._mskPaperEdgeDrag = forceCorner ? false : !cornerGrab;
			if (flipEl._mskPaperEdgeDrag) flipEl._mskPaperCornerY = gy;
			else flipEl._mskPaperCornerY = fromTop <= fromBot ? 0 : H;
		}
		let cornerY = flipEl._mskPaperCornerY;
		let fx = (typeof flipEl._mskPaperTx === 'number') ? flipEl._mskPaperTx - box.left : cornerX;
		let fy = py;
		const minX = dir < 0 ? -W : 0;
		const maxX = dir < 0 ? W : W * 2;
		fx = Math.max(minX, Math.min(maxX, fx));
		fy = Math.max(-H * 0.08, Math.min(H * 1.08, fy));
		if (flipEl._mskPaperEdgeDrag && !flipEl._mskPaperAnim) {
			cornerY = fy;
			flipEl._mskPaperCornerY = fy;
		}
		if (flipEl._mskPaperAnim && typeof flipEl._mskHoldFx === 'number') {
			const hp = flipEl._mskHoldP || 0;
			if (p + 0.001 >= hp) {
				const u = Math.max(0, Math.min(1, (p - hp) / Math.max(0.001, 1 - hp)));
				const endX = dir < 0 ? -W : W * 2;
				const endY = cornerY;
				fx = flipEl._mskHoldFx + (endX - flipEl._mskHoldFx) * u;
				fy = flipEl._mskHoldFy + (endY - flipEl._mskHoldFy) * u;
			} else {
				const u = Math.max(0, Math.min(1, (hp - p) / Math.max(0.001, hp)));
				fx = flipEl._mskHoldFx + (cornerX - flipEl._mskHoldFx) * u;
				fy = flipEl._mskHoldFy + (cornerY - flipEl._mskHoldFy) * u;
			}
		}
		const glued = mskGlueSpine(cornerX, cornerY, fx, fy, W, H, dir);
		fx = glued.fx;
		fy = glued.fy;
		/*
		 * Phone LS / one-page: blød unlock EFTER lim (Om mig↔Kontakt + Om mig↔Projekter).
		 * Tip følger lim/finger tidligt; progress låser gradvist op til fuld peel. Ikke lim-slack.
		 */
		if (
			singlePagePaint &&
			!flipEl._mskPaperAnim &&
			(flipEl.classList.contains('about-contact-turn__flip') ||
				flipEl.classList.contains('contact-about-turn__flip') ||
				flipEl.classList.contains('about-projects-turn__flip') ||
				flipEl.classList.contains('projects-about-turn__flip'))
		) {
			const endX = dir < 0 ? -W : W * 2;
			const progX = cornerX + (endX - cornerX) * p;
			const unlock = p * p; /* sent i trækket = mere progress, tidligt = papir-feel */
			const mix = 0.22 + 0.78 * unlock;
			if (dir < 0) {
				const want = Math.min(fx, progX);
				fx = fx + (want - fx) * mix;
			} else {
				const want = Math.max(fx, progX);
				fx = fx + (want - fx) * mix;
			}
		}
		if (!flipEl._mskPaperAnim) {
			flipEl._mskHoldFx = fx;
			flipEl._mskHoldFy = fy;
			flipEl._mskHoldP = p;
		}
		let vx = fx - cornerX;
		let vy = fy - cornerY;
		let len = Math.hypot(vx, vy);
		const poly = (pts) => 'polygon(' + pts.map((pt) => pt[0].toFixed(1) + 'px ' + pt[1].toFixed(1) + 'px').join(',') + ')';
		let flat = null;
		let cuts = null;
		// Om mig→Projekter: start peel-hul lidt tidligere, så Projekter ikke først dukker op midt i trækket.
		const peelMinLen = flipEl.classList.contains('about-projects-turn__flip') ? 3 : 8;
		if (len > peelMinLen) {
			const nx = vx / len;
			const ny = vy / len;
			const mx = (cornerX + fx) / 2;
			const my = (cornerY + fy) / 2;
			const side = (x, y) => (x - mx) * nx + (y - my) * ny;
			const verts = [[0, 0], [W, 0], [W, H], [0, H]];
			const out = [];
			const peeled = [];
			const found = [];
			for (let i = 0; i < 4; i++) {
				const a = verts[i];
				const b = verts[(i + 1) % 4];
				const s1 = side(a[0], a[1]);
				const s2 = side(b[0], b[1]);
				const keepA = s1 >= -0.4;
				const keepB = s2 >= -0.4;
				if (keepA) out.push(a);
				else peeled.push(a);
				if ((keepA && !keepB) || (!keepA && keepB)) {
					const t = s1 / (s1 - s2);
					const hit = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
					out.push(hit);
					peeled.push(hit);
					found.push(hit);
				}
			}
			if (found.length >= 2 && out.length >= 3 && peeled.length >= 3) {
				flat = out;
				cuts = found;
				// The corner lifts with the finger from the first pull.
				const flapPoly = peeled;
				const a11 = 1 - 2 * nx * nx;
				const a21 = -2 * nx * ny;
				const a12 = -2 * nx * ny;
				const a22 = 1 - 2 * ny * ny;
				const tx = 2 * nx * nx * mx + 2 * nx * ny * my;
				const ty = 2 * nx * ny * mx + 2 * ny * ny * my;
				curl.flap.style.display = 'block';
				curl.flap.style.clipPath = poly(flapPoly);
				curl.flap.style.transformOrigin = '0 0';
				curl.flap.style.transform = 'matrix(' + [a11, a21, a12, a22, tx, ty].map((n) => n.toFixed(4)).join(',') + ')';
				const flapFrame = curl.flap.querySelector('iframe');
				if (flapFrame) {
					let frameLeft = 0;
					try { frameLeft = parseFloat(getComputedStyle(flapFrame).left) || 0; } catch (e) {}
					const mirrorAt = (W * 0.5) - frameLeft;
					flapFrame.style.setProperty('transform-origin', '0px 0px', 'important');
					flapFrame.style.setProperty('transform', 'matrix(-1,0,0,1,' + (mirrorAt * 2).toFixed(2) + ',0)', 'important');
				}
				curl.flap.style.opacity = '1';
				curl.shade.style.display = 'none';
				let tabletFold = false;
				let desktopFine = false;
				try {
					desktopFine = !!(window.matchMedia && window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches);
					tabletFold = !!(typeof mskIsComputerLikeFoldViewport === 'function' && mskIsComputerLikeFoldViewport());
				} catch {}
				// Same fold as tablet/computer: blank lined flap on portrait (incl. phone).
				if (flipEl.classList.contains('projects-about-turn__flip')) {
					if (!(desktopFine || tabletFold)) {
						curl.flap.style.setProperty('display', 'none', 'important');
					} else if (flapFrame) {
						const portraitBlankFlap = !!(
							typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()
						);
						if (portraitBlankFlap) {
							mskApplyBlankLinedPaper(curl.flap);
							flapFrame.style.setProperty('opacity', '0', 'important');
							flapFrame.style.setProperty('visibility', 'hidden', 'important');
							flapFrame.style.setProperty('display', 'none', 'important');
						} else {
							curl.flap.style.setProperty('background-color', '#f5f5f0', 'important');
							curl.flap.style.setProperty('background-image', 'none', 'important');
							try {
								const doc = flapFrame.contentDocument;
								if (doc) {
									doc.documentElement.style.setProperty('background', '#f5f5f0', 'important');
									if (doc.body) doc.body.style.setProperty('background', '#f5f5f0', 'important');
								}
							} catch {}
						}
					}
				} else if (
					flapFrame &&
					(tabletFold ||
						flipEl.classList.contains('about-projects-turn__flip') ||
						flipEl.classList.contains('contact-about-turn__flip') ||
						flipEl.classList.contains('about-contact-turn__flip') ||
						flipEl.classList.contains('about-biocv-turn__flip') ||
						(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()))
				) {
					const portraitBlankFlap = !!(
						typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()
					);
					if (portraitBlankFlap) {
						/* Portræt: flig = tomt linjeret papir (Kontakt→Om mig + øvrige peels). */
						mskApplyBlankLinedPaper(curl.flap);
						flapFrame.style.setProperty('opacity', '0', 'important');
						flapFrame.style.setProperty('visibility', 'hidden', 'important');
						flapFrame.style.setProperty('display', 'none', 'important');
					} else {
						// Tablet landskab / Om mig→Projekter: keep the turned page opaque.
						curl.flap.style.setProperty('background-color', '#f5f5f0', 'important');
						if (flipEl.classList.contains('about-projects-turn__flip')) {
							// Projekter på flap så snart peelen har geometri — ikke først ved midten
							// (ellers kommer designet “for sent” i trækket, jf. IMG_7906).
							flapFrame.style.setProperty('opacity', '1', 'important');
							flapFrame.style.setProperty('visibility', 'visible', 'important');
							flapFrame.style.setProperty('display', 'block', 'important');
						}
						try {
							const doc = flapFrame.contentDocument;
							if (doc) {
								doc.documentElement.style.setProperty('background', '#f5f5f0', 'important');
								if (doc.body) doc.body.style.setProperty('background', '#f5f5f0', 'important');
							}
						} catch {}
					}
				}
			}
		}
		curl.front.style.zIndex = '2';
		curl.front.style.transform = 'none';
		curl.flap.style.zIndex = '6';
		const portraitBlankFlapOnly = !!(
			typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()
		);
		if (curl.held) {
			curl.front.querySelectorAll('iframe').forEach((fr) => {
				let on = fr === curl.held;
				if (portraitBlankFlapOnly) {
					const cn = fr.className || '';
					/* Behold kun kildesiden på forsiden — destination væk fra folden. */
					if (flipEl.classList.contains('about-projects-turn__flip') ||
						flipEl.classList.contains('about-contact-turn__flip')) {
						on = cn.indexOf('flip-front--about') !== -1;
					} else if (flipEl.classList.contains('contact-about-turn__flip')) {
						on = cn.indexOf('flip-front--contact') !== -1;
					} else if (flipEl.classList.contains('projects-about-turn__flip')) {
						on = cn.indexOf('projects-about-turn__flip-front') !== -1;
					} else if (flipEl.classList.contains('about-biocv-turn__flip')) {
						on = cn.indexOf('about-biocv-flip-front') !== -1 || fr === curl.held;
					}
				}
				fr.style.setProperty('display', on ? 'block' : 'none', 'important');
				fr.style.setProperty('visibility', on ? 'visible' : 'hidden', 'important');
				fr.style.setProperty('opacity', on ? '1' : '0', 'important');
			});
		}
		// The face clip does not clip the iframe. An opaque sheet stops the
		// next page showing through the paper the finger is still holding.
		if (curl.held) {
			curl.held.style.setProperty('background', '#f5f5f0', 'important');
			if (flipEl.classList.contains('about-projects-turn__flip')) {
				try {
					const doc = curl.held.contentDocument;
					if (doc) {
						doc.documentElement.style.setProperty('background', '#f5f5f0', 'important');
						if (doc.body) doc.body.style.setProperty('background', '#f5f5f0', 'important');
					}
				} catch {}
			}
		}
		if (portraitBlankFlapOnly && curl.flap) {
			/* Kun fligen/bagsiden er tomt papir — forsiden beholder designet. */
			mskApplyBlankLinedPaper(curl.flap);
			try { flipEl.style.setProperty('background', 'transparent', 'important'); } catch (_) {}
			curl.front.style.background = '#f5f5f0';
			curl.front.style.setProperty('background-color', '#f5f5f0', 'important');
		} else {
			curl.front.style.background = '#f5f5f0';
			curl.front.style.setProperty('background-color', '#f5f5f0', 'important');
		}
		let desktopFineLand = false;
		let tabletFoldLand = false;
		try {
			desktopFineLand = !!(window.matchMedia && window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches);
			tabletFoldLand = !!(typeof mskIsComputerLikeFoldViewport === 'function' && mskIsComputerLikeFoldViewport());
		} catch {}
		const computerLikeLand = desktopFineLand || tabletFoldLand;
		const aboutToProjectsFold = flipEl.classList.contains('about-projects-turn__flip');
		// Landing Projekter -> Om mig: the left page is already Om mig. Fading the
		// sheet here reveals the old Projekter design for a moment.
		const holdProjectsAbout = computerLikeLand && flipEl.classList.contains('projects-about-turn__flip') && !!flipEl._mskPaperAnim && p >= 0.5;
		if (!flat) {
			if (!holdProjectsAbout) curl.flap.style.display = 'none';
			curl.shade.style.display = 'none';
			// Placing the sheet can collapse the fold for a moment. The page
			// underneath must stay, so the old sheet must not snap back over it.
			// Om mig→Projekter: først sent — ellers forsvinder arket midt i peelen (hak).
			let placing = false;
			if (aboutToProjectsFold && computerLikeLand && p >= 0.88) placing = true;
			curl.front.style.clipPath = (placing || holdProjectsAbout) ? 'polygon(0px 0px, 0px 0px, 0px 0px)' : 'none';
		} else {
			curl.front.style.clipPath = poly(flat);
		}
		if (aboutToProjectsFold) {
			const turn = flipEl.parentElement;
			const underLeft = turn && turn.querySelector('.about-projects-turn__under--left .about-projects-turn__under-frame--projects');
			const underAbout = turn && turn.querySelector('.about-projects-turn__under--left .about-projects-turn__under-frame--about');
			/*
			 * Tablet-drag: vent på peel-hul (flat), ellers skinner mindmap igennem Om mig.
			 * Telefon MENU: clip styrer hullet — Projekter under SKAL være synlig fra start
			 * (ellers forsvinder “revealed” Projekter midt i peelen når flat flicker).
			 */
			const phoneMenu = !!(flipEl._mskPhoneMenuPaper);
			const showProjects = phoneMenu ? (p > 0.01) : (p > 0 && !!flat);
			if (showProjects) {
				if (underLeft) {
					underLeft.style.setProperty('left', '0px', 'important');
					underLeft.style.setProperty('opacity', '1', 'important');
					underLeft.style.setProperty('visibility', 'visible', 'important');
					underLeft.style.setProperty('display', 'block', 'important');
					try { underLeft.classList.add('is-loaded'); } catch (_) {}
				}
				if (underAbout) underAbout.style.setProperty('opacity', '0', 'important');
				try {
					const ov = flipEl.closest('.about-projects-transition');
					if (ov) {
						ov.classList.add('swap-under-left');
						ov.classList.add('swap-under-left-ready');
					}
				} catch {}
			} else if (!phoneMenu) {
				if (underLeft) underLeft.style.setProperty('opacity', '0', 'important');
				if (underAbout) underAbout.style.setProperty('opacity', '1', 'important');
			}
		}
		/* Om mig→Kontakt: one-page (inkl. phone LS) — Kontakt under skal fylde hele fladen, ikke -50vw */
		if (flipEl.classList.contains('about-contact-turn__flip')) {
			let singlePage = false;
			try {
				singlePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
			} catch (_) {}
			if (singlePage) {
				const turn = flipEl.parentElement;
				const underRight = turn && turn.querySelector('.about-contact-turn__under--right');
				const underContact = turn && turn.querySelector('.about-contact-turn__under--right .about-contact-turn__under-frame--contact');
				const underAboutR = turn && turn.querySelector('.about-contact-turn__under--right .about-contact-turn__under-frame--about');
				if (underRight) {
					underRight.style.setProperty('opacity', '1', 'important');
					underRight.style.setProperty('pointer-events', 'none', 'important');
					underRight.style.setProperty('left', '0px', 'important');
					underRight.style.setProperty('right', 'auto', 'important');
					underRight.style.setProperty('width', '100vw', 'important');
					underRight.style.setProperty('height', '100%', 'important');
					underRight.style.setProperty('z-index', '2', 'important');
				}
				if (underContact) {
					underContact.style.setProperty('left', '0px', 'important');
					underContact.style.setProperty('right', 'auto', 'important');
					underContact.style.setProperty('width', '100vw', 'important');
					underContact.style.setProperty('min-width', '100vw', 'important');
					underContact.style.setProperty('opacity', '1', 'important');
					underContact.style.setProperty('visibility', 'visible', 'important');
					underContact.style.setProperty('display', 'block', 'important');
					underContact.style.setProperty('transform', 'none', 'important');
					try { underContact.classList.add('is-loaded'); } catch (_) {}
				}
				if (underAboutR) {
					underAboutR.style.setProperty('opacity', '0', 'important');
					underAboutR.style.setProperty('visibility', 'hidden', 'important');
					underAboutR.style.setProperty('display', 'none', 'important');
				}
				try {
					const ov = flipEl.closest('.about-contact-transition');
					if (ov && p > 0) ov.classList.add('swap-under-right');
				} catch (_) {}
				try { mskApplyAboutContactPortraitFullPage(flipEl.closest('.about-contact-transition') || turn); } catch (_) {}
			}
		}
		/* Kontakt→Om mig: one-page — Om mig under skal fylde hele fladen */
		if (flipEl.classList.contains('contact-about-turn__flip')) {
			let singlePageCA = false;
			try {
				singlePageCA = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
			} catch (_) {}
			if (singlePageCA) {
				const turn = flipEl.parentElement;
				const underLeft = turn && turn.querySelector('.contact-about-turn__under--left');
				const underAbout = turn && turn.querySelector('.contact-about-turn__under--left .contact-about-turn__under-frame--about');
				const underContactL = turn && turn.querySelector('.contact-about-turn__under--left .contact-about-turn__under-frame--contact');
				if (underLeft) {
					underLeft.style.setProperty('opacity', '1', 'important');
					underLeft.style.setProperty('pointer-events', 'none', 'important');
					underLeft.style.setProperty('left', '0px', 'important');
					underLeft.style.setProperty('right', 'auto', 'important');
					underLeft.style.setProperty('width', '100vw', 'important');
					underLeft.style.setProperty('height', '100%', 'important');
					underLeft.style.setProperty('z-index', '2', 'important');
				}
				if (underAbout) {
					underAbout.style.setProperty('left', '0px', 'important');
					underAbout.style.setProperty('right', 'auto', 'important');
					underAbout.style.setProperty('width', '100vw', 'important');
					underAbout.style.setProperty('min-width', '100vw', 'important');
					underAbout.style.setProperty('opacity', '1', 'important');
					underAbout.style.setProperty('visibility', 'visible', 'important');
					underAbout.style.setProperty('display', 'block', 'important');
					underAbout.style.setProperty('transform', 'none', 'important');
					try { underAbout.classList.add('is-loaded'); } catch (_) {}
				}
				if (underContactL) {
					underContactL.style.setProperty('opacity', '0', 'important');
					underContactL.style.setProperty('visibility', 'hidden', 'important');
					underContactL.style.setProperty('display', 'none', 'important');
				}
				try {
					const ov = flipEl.closest('.contact-about-transition');
					if (ov && p > 0) ov.classList.add('swap-under-left');
				} catch (_) {}
				try { mskApplyAboutContactPortraitFullPage(flipEl.closest('.contact-about-transition') || turn); } catch (_) {}
			}
		}
		// Hold front uigennemsigtig under træk — fade kun i den sidste landingsfase.
		const land = (flipEl._mskPaperAnim && p > 0.92) ? Math.max(0, 1 - (p - 0.92) / 0.08) : 1;
		curl.front.style.setProperty('opacity', String(land), 'important');
		curl.flap.style.opacity = holdProjectsAbout ? '1' : (flat ? String(land) : '0');
		curl.shade.style.opacity = String(land);
		if (curl.back) {
			curl.back.style.setProperty('display', curl.live ? 'none' : '', 'important');
			curl.back.style.setProperty('visibility', curl.live ? 'hidden' : '', 'important');
			curl.back.style.setProperty('opacity', curl.live ? '0' : '1', 'important');
		}
		if (curl.live) {
			flipEl.querySelectorAll('[class*="flip-backface"]').forEach((el) => {
				el.style.setProperty('opacity', '0', 'important');
				el.style.setProperty('visibility', 'hidden', 'important');
			});
		}
		flipEl._mskPaperP = p;
		flipEl._mskPaperSign = dir;
		return true;
	}
	function mskPaperDragRelease(flipEl, sign, progress, onDone) {
		if (!flipEl) return null;
		if (flipEl._mskPaperPaintRaf) {
			cancelAnimationFrame(flipEl._mskPaperPaintRaf);
			flipEl._mskPaperPaintRaf = 0;
		}
		if (!mskIsTabletPaperDrag()) return null;
		const dir = sign < 0 ? -1 : 1;
		if (flipEl._mskPaperQueued) {
			const queued = flipEl._mskPaperQueued;
			flipEl._mskPaperQueued = null;
			mskPaintPaperDrag(flipEl, queued.progress, queued.sign, true);
		}
		if (!flipEl._mskLiveCurl && !flipEl.querySelector(':scope > .msk-paper-mesh')) return null;
		const flick = dir < 0 ? -(flipEl._mskPaperFlick || 0) : (flipEl._mskPaperFlick || 0);
		const complete = progress >= 0.16 || (progress >= 0.08 && flick > 0.3);
		const from = Math.max(0, Math.min(1, flipEl._mskPaperP || progress || 0));
		const to = complete ? 1 : 0;
		const ms = flick > 0.9 ? 280 : 420;
		const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
		flipEl._mskPaperSettling = true;
		if (flipEl._mskPaperSettleRaf) cancelAnimationFrame(flipEl._mskPaperSettleRaf);
		const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
		const finish = () => {
			flipEl._mskPaperSettleRaf = 0;
			flipEl._mskPaperSettling = false;
			try { if (typeof onDone === 'function') onDone({ complete: complete }); } catch {}
		};
		const step = (now) => {
			if (!flipEl.isConnected) {
				finish();
				return;
			}
			const u = Math.max(0, Math.min(1, ((now || Date.now()) - t0) / ms));
			const p = from + (to - from) * ease(u);
			flipEl._mskPaperSettling = false;
			flipEl._mskPaperAnim = true;
			mskPaintPaperDrag(flipEl, p, dir, true);
			flipEl._mskPaperAnim = false;
			flipEl._mskPaperSettling = true;
			if (u < 1) flipEl._mskPaperSettleRaf = requestAnimationFrame(step);
			else finish();
		};
		flipEl._mskPaperSettleRaf = requestAnimationFrame(step);
		return { complete: complete, ms: ms };
	}
	// A cancelled click-drag must leave the sheet ready to lift again.
	// Removing the overlay also removes the edge signal.
	function mskParkPageTurnOverlay(overlay, flipEl) {
		try {
			if (flipEl) {
				if (flipEl._mskPaperSettleRaf) {
					cancelAnimationFrame(flipEl._mskPaperSettleRaf);
					flipEl._mskPaperSettleRaf = 0;
				}
				if (flipEl._mskPaperPaintRaf) {
					cancelAnimationFrame(flipEl._mskPaperPaintRaf);
					flipEl._mskPaperPaintRaf = 0;
				}
				flipEl._mskPaperQueued = null;
				flipEl._mskPaperCornerY = null;
				flipEl._mskPaperSideBand = false;
				flipEl._mskPaperTx = null;
				flipEl._mskPaperTy = null;
				flipEl._mskPaperAnim = false;
				flipEl._mskPaperSettling = false;
				flipEl._mskHoldFx = null;
				flipEl.style.transition = '';
				flipEl.style.animation = '';
				flipEl.style.transform = '';
				flipEl.style.clipPath = '';
				flipEl.style.overflow = '';
				flipEl.style.background = '';
				const curl = flipEl._mskLiveCurl;
				if (curl) {
					if (curl.front) {
						curl.front.style.clipPath = '';
						curl.front.style.opacity = '';
						curl.front.style.background = '';
						curl.front.style.removeProperty('background-color');
						curl.front.querySelectorAll('iframe').forEach((fr) => {
							fr.style.removeProperty('display');
							fr.style.removeProperty('visibility');
							fr.style.removeProperty('opacity');
							fr.style.removeProperty('background');
						});
					}
					if (curl.flap) {
						try { curl.flap.remove(); } catch { curl.flap.style.display = 'none'; }
					}
					if (curl.shade) {
						try { curl.shade.remove(); } catch { curl.shade.style.display = 'none'; }
					}
					flipEl._mskLiveCurl = null;
				}
				try {
					flipEl.querySelectorAll('[class*="flip-backface"], [class*="flip-face"]').forEach((el) => {
						el.style.removeProperty('opacity');
						el.style.removeProperty('visibility');
						el.style.removeProperty('display');
					});
				} catch {}
			}
		} catch {}
		try {
			if (!overlay) return;
			overlay.classList.remove('is-ready', 'is-turning', 'swap-under-left', 'swap-under-right', 'swap-flip-mid', 'msk-snap-hover', 'swap-under-left-ready');
			overlay.classList.add('is-preloading');
			overlay.style.transition = '';
			overlay.style.opacity = '';
			overlay.style.clipPath = '';
			// Fjern inline under-iframe styles fra peel (ellers kan Projekter/Om mig “klæbe”).
			overlay.querySelectorAll('iframe').forEach((fr) => {
				try {
					fr.style.removeProperty('opacity');
					fr.style.removeProperty('left');
					fr.style.removeProperty('visibility');
					fr.style.removeProperty('display');
					fr.style.removeProperty('background');
					fr.style.removeProperty('transform');
				} catch {}
			});
		} catch {}
	}

	// Projekter -> Om mig: RIGHT page turns to the LEFT (full 180°, no snaps).
	(function initProjectsToAboutFlip() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/projects.html') && !path.endsWith('projects.html')) return;
		} catch {
			return;
		}
		/* Preview-iframes / indlejret projects: ingen overlay-prewarm (rekursive iframes + dobbelt nav i menu). */
		if (mskSkipNestedProjectsBookInits()) return;

		const FLIP_MS = getPageFlipMs(5200); // matches CSS `--pageFlipMs`
		const NAV_MS = 140;

		function ensureOverlay() {
			let overlay = document.querySelector('.projects-about-transition');
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'projects-about-transition';
				overlay.innerHTML = `
					<div class="projects-about-turn" aria-hidden="true">
						<div class="projects-about-under projects-about-under--left">
							<iframe class="projects-about-frame projects-about-frame--left projects-about-under-frame projects-about-under-frame--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (left)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="projects-about-under projects-about-under--right">
							<iframe class="projects-about-frame projects-about-frame--right projects-about-under-frame projects-about-under-frame--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="projects-about-frame projects-about-frame--right projects-about-under-frame projects-about-under-frame--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (right)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<div class="projects-about-turn__flip">
							<div class="projects-about-turn__flip-face projects-about-turn__flip-face--front">
								<iframe class="projects-about-frame projects-about-frame--right projects-about-turn__flip-front" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right turning sheet)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="projects-about-turn__flip-face projects-about-turn__flip-face--back">
								<iframe class="projects-about-frame projects-about-frame--left projects-about-turn__flip-back" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left on backface)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
			return overlay;
		}

		// NOTE: we avoid cross-document style injection for previews (file:// can block it).
		// Instead, the iframe URLs include `?preview=1` and the page styles hide nav themselves.

		function prepOneFrame(fr) {
			try {
				if (!fr || !fr.contentDocument) return false;
				const doc = fr.contentDocument;
				// Make the preview pages hide nav/edge UI etc.
				// (CSS keys off `html.transition-preview`.)
				doc.documentElement.classList.add('transition-preview');
				// Back-compat with older selectors that might exist in some pages.
				doc.documentElement.classList.add('home-preview');
				doc.documentElement.classList.add('home-preview-reveal');
				let navH = 52;
				try {
					const nb = document.querySelector('.navbar');
					if (nb && nb.getBoundingClientRect) {
						const bottom = Math.round(nb.getBoundingClientRect().bottom);
						if (bottom > 8) navH = bottom;
					}
				} catch (_) {}
				doc.documentElement.dataset.mskPreviewNavH = String(navH);
				try {
					fr.contentWindow.dispatchEvent(new Event('msk-relayout-projects-mindmap'));
				} catch (_) {}
				fr.dataset.homePreviewReady = '1';
				return true;
			} catch {
				return false;
			}
		}

		function wireFramesOnce(overlay) {
			if (!overlay || overlay.dataset.framesWired === '1') return;
			overlay.dataset.framesWired = '1';
			const frames = Array.from(overlay.querySelectorAll('iframe'));
			frames.forEach((fr) => {
				// Mark loaded without relying on contentDocument access (file:// safe)
				try {
					fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true });
				} catch {}
				// If already loaded from cache, `load` may not fire again.
				try {
					const d = fr.contentDocument;
					if (d && (d.readyState === 'complete' || d.readyState === 'interactive')) {
						fr.classList.add('is-loaded');
					}
				} catch {}
				if (!prepOneFrame(fr)) fr.addEventListener('load', () => prepOneFrame(fr), { once: true });
			});
		}

		function watchSeamSwap(overlay) {
			let done = false;
			const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
			const fallbackMs = Math.round(FLIP_MS * 0.5);

			function angleDegFromMatrix3d(transformStr) {
				try {
					const s = String(transformStr || '').trim();
					if (!s || s === 'none') return null;
					if (!s.startsWith('matrix3d(') || !s.endsWith(')')) return null;
					const nums = s.slice(9, -1).split(',').map((v) => Number(String(v).trim()));
					if (nums.length !== 16 || nums.some((n) => !Number.isFinite(n))) return null;
					const m11 = nums[0];
					const m31 = nums[8];
					const rad = Math.atan2(m31, m11);
					return (rad * 180) / Math.PI;
				} catch {
					return null;
				}
			}

			function tick() {
				if (done) return;
				if (!overlay || !overlay.classList || !overlay.classList.contains('is-turning')) return;
				try {
					const flipEl = overlay.querySelector('.projects-about-turn__flip');
					if (flipEl && window.getComputedStyle) {
						const tf = window.getComputedStyle(flipEl).transform;
						const ang = angleDegFromMatrix3d(tf);
						// Right page flips LEFT: 0 -> -180. Seam is -90deg.
						if (typeof ang === 'number' && ang <= -90) {
							overlay.classList.add('swap-flip-mid');
							done = true;
							return;
						}
					}
				} catch {}

				const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
				if ((now - startAt) >= fallbackMs) {
					try { overlay.classList.add('swap-flip-mid'); } catch {}
					done = true;
					return;
				}
				requestAnimationFrame(tick);
			}
			requestAnimationFrame(tick);
		}

		// Prewarm overlay/iframes — ALDRIG på telefon (5× projects/about preview = load-storm).
		// Desktop/tablet: keep seam warm. Phone MENU uses leaf-chain on demand.
		try {
			if (!(typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly())) {
				const pre = ensureOverlay();
				wireFramesOnce(pre);
			}
		} catch {}

		function startFlipToAbout(targetHref) {
			const body = document.body;
			// Prevent double-starting while an existing flip is running.
			if (body.classList.contains('projects-about-flip-active')) return;

			body.classList.add('projects-about-flip-active');
			body.style.overflow = 'hidden';

			const overlay = ensureOverlay();
			wireFramesOnce(overlay);
			try { overlay.classList.remove('is-ready', 'is-turning', 'swap-under-right', 'swap-flip-mid', 'msk-phone-menu-paper-flip'); } catch {}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			const flipEl = overlay && overlay.querySelector ? overlay.querySelector('.projects-about-turn__flip') : null;

			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			/* Telefon MENU: papir-peel (bladre) — ikke flad side-slide. */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) {
				try {
					overlay.classList.add('is-ready', 'is-turning', 'swap-under-right', 'msk-phone-menu-paper-flip');
				} catch {}
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				mskAnimatePhoneMenuPaperFlip(flipEl, -1, Math.min(FLIP_MS, 900), () => {
					try { window.location.href = targetHref; } catch {}
				});
				return;
			}

			// Show overlay first (avoid a 1-frame blink), then start the flip.
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					try { overlay.classList.add('is-ready'); } catch {}
					requestAnimationFrame(() => {
						try { overlay.classList.add('is-turning'); } catch {}
						// Right under-page can switch immediately (it is covered by turning sheet early).
						try { overlay.classList.add('swap-under-right'); } catch {}
						// Seam: swap the FLIPPING page content exactly at 90deg.
						watchSeamSwap(overlay);
						// Safety fallback (in case transform can't be read).
						window.setTimeout(() => {
							try { overlay.classList.add('swap-flip-mid'); } catch {}
						}, Math.round(FLIP_MS * 0.5));
					});
				});
			});

			navigateAfterFlip({ element: flipEl, fallbackMs: FLIP_MS + NAV_MS, href: targetHref });
		}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			/* Telefon MENU: leaf-chain håndterer Om mig / Kontakt — ingen 5-iframe overlay her. */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			const hrefLower = hrefAttr.toLowerCase();
			if (!(hrefLower === 'about.html' || hrefLower.startsWith('about.html#') || hrefLower.startsWith('about.html?'))) return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			try { e.stopImmediatePropagation(); } catch {}
			startFlipToAbout(a.href);
		}, true);


		// Drag-to-turn from Projekter -> Om mig (corner pull).
		(function initProjectsToAboutDrag() {
			const DRAG_CLASS = 'projects-about-dragging';
			const COMPLETE_THRESHOLD = 0.5; // only commit after passing the middle
			const DRAG_PX = Math.max(260, Math.min(520, Math.round((mskViewportSize().w || window.innerWidth) * 0.38)));

			let handle = null;
			let dragging = false;
			let startX = 0;
			let progress = 0;
			let rafId = 0;

			function clamp01(x) { return Math.max(0, Math.min(1, x)); }

			function ensureHandle() {
				if (handle && document.body.contains(handle)) return handle;
				handle = document.createElement('div');
				handle.className = 'page-turn-handle page-turn-handle--right';
				handle.setAttribute('aria-hidden', 'true');
				document.body.appendChild(handle);
				try { mskSizePaperHandles(); } catch {}
				return handle;
			}

			function setProgress(p, flipEl, overlay) {
				progress = clamp01(p);
				const angle = -180 * progress;
				try {
					if (overlay) {
						// The opening is Om mig's right page (CV and udmærkelser).
						// Do not swap the turning sheet itself onto Om mig's left page mid-drag.
						if (progress > 0) overlay.classList.add('swap-under-right');
						else overlay.classList.remove('swap-under-right');
						overlay.classList.remove('swap-flip-mid');
					}
				} catch {}
				try {
					if (flipEl && !mskPaintPaperDrag(flipEl, progress, -1)) {
						flipEl.style.animation = 'none';
						flipEl.style.transition = 'none';
						flipEl.style.transform = `rotateY(${angle}deg)`;
					}
				} catch {}
			}

			function cleanupDragState(overlay, flipEl) {
				dragging = false;
				if (rafId) cancelAnimationFrame(rafId);
				rafId = 0;
				try { document.body.classList.remove(DRAG_CLASS, 'projects-about-flip-active'); } catch {}
				try { document.body.style.overflow = ''; } catch {}
				try {
					if (flipEl) {
						flipEl._mskPaperCornerY = null;
						flipEl._mskPaperTouch = null;
						flipEl._mskPaperEdgeDrag = false;
						flipEl._mskHoldFx = null;
						flipEl.style.transition = '';
						flipEl.style.animation = '';
						flipEl.style.transform = '';
						const curl = flipEl._mskLiveCurl;
						if (curl && curl.front) {
							curl.front.style.clipPath = '';
							curl.front.style.opacity = '';
						}
						if (curl && curl.flap) curl.flap.style.display = 'none';
					}
				} catch {}
				try {
					if (overlay) {
						overlay.classList.remove('is-ready', 'is-turning', 'swap-under-right', 'swap-flip-mid');
						overlay.classList.add('is-preloading');
					}
				} catch {}
			}

			function frameHasPaint(fr) {
				try {
					const doc = fr && fr.contentDocument;
					return !!(doc && doc.body && doc.body.childElementCount > 2);
				} catch (err) {
					return false;
				}
			}

			function startDrag(e) {
				if (dragging) return;
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (typeof mskPointerHitsNavChrome === 'function' && mskPointerHitsNavChrome(e)) return;
				if (!e || e.button !== 0) return;
				if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
				e.preventDefault();

				dragging = true;
				startX = e.clientX;

				const body = document.body;
				body.classList.add(DRAG_CLASS);
				body.style.overflow = 'hidden';

				let overlay = document.querySelector('.projects-about-transition');
				if (!overlay) overlay = ensureOverlay();
				try { overlay.classList.remove('swap-under-right', 'swap-flip-mid', 'is-ready', 'is-turning'); } catch {}
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				const flipEl = overlay.querySelector('.projects-about-turn__flip');
				if (flipEl) {
					flipEl._mskPaperCornerY = null;
					flipEl._mskHoldFx = null;
					flipEl._mskPaperSideBand = false;
					flipEl._mskPaperTouch = null;
					flipEl._mskPaperEdgeDrag = false;
				}
				try { mskPaperNotePointer(flipEl, e); } catch {}
				const frontFrame = flipEl && flipEl.querySelector('[class*="flip-face--front"] iframe');
				function revealOverlay() {
					if (!dragging || !overlay) return;
					if (frontFrame && !frameHasPaint(frontFrame)) return;
					body.classList.add('projects-about-flip-active');
					try { overlay.classList.add('is-ready', 'is-turning'); } catch {}
				}
				if (frontFrame && !frameHasPaint(frontFrame)) {
					frontFrame.addEventListener('load', revealOverlay, { once: true });
				} else {
					revealOverlay();
				}
				// Full-screen pointer catcher so we keep receiving move events even when the pointer
				// passes over iframes (without this, drag can "stop" around the middle).
				const catcher = document.createElement('div');
				catcher.setAttribute('aria-hidden', 'true');
				catcher.style.position = 'fixed';
				catcher.style.inset = '0';
				catcher.style.zIndex = '100000';
				catcher.style.background = 'transparent';
				catcher.style.pointerEvents = 'auto';
				catcher.style.touchAction = 'none';
				try { document.body.appendChild(catcher); } catch {}
				try { catcher.setPointerCapture && catcher.setPointerCapture(e.pointerId); } catch {}

				const frames = Array.from(overlay.querySelectorAll('iframe'));
				frames.forEach((fr) => {
					try { fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true }); } catch {}
					if (!prepOneFrame(fr)) fr.addEventListener('load', () => prepOneFrame(fr), { once: true });
				});

				// Start flat, unless the pointer has already moved.
				requestAnimationFrame(() => {
					if (progress > 0) return;
					setProgress(0, flipEl, overlay);
				});

				function onMove(ev) {
					if (!dragging) return;
					const x = (ev && typeof ev.clientX === 'number') ? ev.clientX : startX;
					const vw = mskViewportSize().w || window.innerWidth || 1;
					const seamX = vw * 0.5;
					let onePage = false;
					try {
						onePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
					} catch (_) {}

					let p = 0;
					if (onePage) {
						const leftEdge = Math.max(8, vw * 0.04);
						if (x >= startX) p = 0;
						else p = Math.min(1, (startX - x) / Math.max(1, startX - leftEdge));
						p = mskPhoneLsPeelEase(p);
					} else if (x >= startX) {
						p = 0;
					} else if (x >= seamX) {
						const denom = Math.max(1, (startX - seamX));
						p = ((startX - x) / denom) * 0.5;
					} else {
						p = 0.5 + ((seamX - x) / Math.max(1, seamX)) * 0.5;
					}
					if (mskIsTabletPaperDrag()) {
						mskPaperNotePointer(flipEl, ev);
						setProgress(p, flipEl, overlay);
					} else if (!rafId) {
						rafId = requestAnimationFrame(() => {
							rafId = 0;
							setProgress(p, flipEl, overlay);
						});
					}
				}

				function onUp(ev) {
					if (!dragging) return;
					dragging = false;
					try {
						if (ev) {
							ev.preventDefault();
							ev.stopPropagation();
						}
					} catch {}
					try { catcher.removeEventListener('pointermove', onMove, true); } catch {}
					try { catcher.removeEventListener('pointerup', onUp, true); } catch {}
					try { catcher.removeEventListener('pointercancel', onUp, true); } catch {}
					window.removeEventListener('pointermove', onMove, true);
					window.removeEventListener('pointerup', onUp, true);
					window.removeEventListener('pointercancel', onUp, true);
					try {
						catcher.addEventListener(
							'click',
							(ce) => {
								try {
									ce.preventDefault();
									ce.stopPropagation();
								} catch {}
							},
							{ capture: true, once: true }
						);
					} catch {}
					window.setTimeout(() => {
						try { catcher.remove(); } catch {}
					}, 400);

					const paperRel = mskPaperDragRelease(flipEl, -1, progress, (info) => {
						if (info && !info.complete) cleanupDragState(overlay, flipEl);
					});
					const shouldComplete = paperRel ? paperRel.complete : (progress >= COMPLETE_THRESHOLD);
					if (!shouldComplete) {
						// Snap back
						try {
							if (flipEl && !paperRel) {
								flipEl.style.transition = 'transform 260ms cubic-bezier(.2,.9,.2,1)';
								flipEl.style.transform = 'rotateY(0deg)';
							}
						} catch {}
						if (!paperRel) window.setTimeout(() => cleanupDragState(overlay, flipEl), 280);
						return;
					}

					mskArmPageTurnGhostClickGuard(520);

					// Complete flip to end
					try {
						if (flipEl && !paperRel) {
							const ease = getPageFlipEase('cubic-bezier(.42,0,.58,1)');
							const remaining = Math.max(0, 1 - progress);
							const finishMs = Math.round(Math.max(420, Math.min(FLIP_MS, FLIP_MS * remaining)));
							flipEl.style.transition = `transform ${finishMs}ms ${ease}`;
							flipEl.style.transform = 'rotateY(-180deg)';
						}
					} catch {}
					// Navigate after the remaining motion finishes (avoids snap after the middle).
					window.setTimeout(() => {
						try { window.location.href = 'about.html'; } catch {}
					}, Math.round(Math.max(520, Math.min(FLIP_MS + 140, (FLIP_MS * (1 - progress)) + 260))));
				}

				// Window, not only the catcher: a mouse click keeps the pointer on the
				// handle, so catcher-only listeners never see the drag toward Om mig.
				catcher.addEventListener('pointermove', onMove, true);
				catcher.addEventListener('pointerup', onUp, true);
				catcher.addEventListener('pointercancel', onUp, true);
				window.addEventListener('pointermove', onMove, true);
				window.addEventListener('pointerup', onUp, true);
				window.addEventListener('pointercancel', onUp, true);
			}

			// Add handle and bind pointerdown.
			const h = ensureHandle();
			try {
				h.addEventListener('pointerdown', (e) => {
					startDrag(e);
				});
			} catch {}

		})();
	})();

	// Projekter -> Kontakt: flip the RIGHT page to the LEFT side.
	(function initProjectsToContactFlip() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/projects.html') && !path.endsWith('projects.html')) return;
		} catch {
			return;
		}
		if (mskSkipNestedProjectsBookInits()) return;

		const FLIP_MS = getPageFlipMs(4200);
		const NAV_MS = 140;

		function ensureOverlay() {
			let overlay = document.querySelector('.projects-contact-transition');
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'projects-contact-transition';
				overlay.innerHTML = `
					<div class="projects-contact-turn" aria-hidden="true">
						<div class="projects-contact-turn__under projects-contact-turn__under--left">
							<iframe class="projects-contact-turn__frame projects-contact-turn__frame--left projects-contact-turn__under-frame projects-contact-turn__under-frame--projects projects-contact-turn__page--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="projects-contact-turn__frame projects-contact-turn__frame--left projects-contact-turn__under-frame projects-contact-turn__under-frame--contact projects-contact-turn__page--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="projects-contact-turn__under projects-contact-turn__under--right">
							<iframe class="projects-contact-turn__frame projects-contact-turn__frame--right projects-contact-turn__under-frame projects-contact-turn__under-frame--projects projects-contact-turn__page--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="projects-contact-turn__frame projects-contact-turn__frame--right projects-contact-turn__under-frame projects-contact-turn__under-frame--contact projects-contact-turn__page--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<div class="projects-contact-turn__flip">
							<div class="projects-contact-turn__flip-face projects-contact-turn__flip-face--front">
								<!-- Swap DESIGN on the FLIPPING page (same pattern as Kontakt -> Om mig) -->
								<iframe class="projects-contact-turn__frame projects-contact-turn__frame--right projects-contact-turn__flip-front projects-contact-turn__flip-front--projects projects-contact-turn__page--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right on turning page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								<iframe class="projects-contact-turn__frame projects-contact-turn__frame--left projects-contact-turn__flip-front projects-contact-turn__flip-front--contact projects-contact-turn__page--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left on turning page after swap)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="projects-contact-turn__flip-face projects-contact-turn__flip-face--back">
								<iframe class="projects-contact-turn__frame projects-contact-turn__frame--left projects-contact-turn__flip-back projects-contact-turn__page--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left on backface)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			return overlay;
		}

		function startFlipToContact(targetHref) {
			const body = document.body;
			if (body.classList.contains('projects-contact-flipping') || document.querySelector('.projects-contact-transition')) return;

			try {
				const old = document.querySelector('.projects-contact-transition');
				if (old) old.remove();
			} catch {}

			const overlay = ensureOverlay();
			try {
				const frames = Array.from(overlay.querySelectorAll('iframe'));
				frames.forEach((fr) => {
					fr.classList.remove('is-loaded');
					fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true });
					// If already loaded from cache, `load` may not fire again.
					try {
						const d = fr.contentDocument;
						if (d && (d.readyState === 'complete' || d.readyState === 'interactive')) {
							fr.classList.add('is-loaded');
						}
					} catch {}
				});
			} catch {}
			overlay.classList.remove('is-ready', 'is-turning', 'swap-under-left', 'swap-under-right', 'swap-flip-mid');

			// Show overlay first (prevents 1-frame blink), then hide the real page.
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					overlay.classList.add('is-ready');
					body.classList.add('projects-contact-flip-active');
					body.classList.add('projects-contact-flipping');
					body.style.overflow = 'hidden';

					requestAnimationFrame(() => overlay.classList.add('is-turning'));

					// Match the other flips: the turning sheet switches exactly at the seam (50%).
					// Before 50%: show Projekter RIGHT on the turning sheet.
					// After 50%: show Kontakt LEFT on the turning sheet, and reveal Kontakt-left underneath.
					const seamMs = Math.round(FLIP_MS * 0.5);
					window.setTimeout(() => overlay.classList.add('swap-flip-mid'), seamMs);
					window.setTimeout(() => overlay.classList.add('swap-under-left'), seamMs);

					const flipEl = overlay && overlay.querySelector ? overlay.querySelector('.projects-contact-turn__flip') : null;
					navigateAfterFlip({ element: flipEl, fallbackMs: FLIP_MS + NAV_MS, href: targetHref });
				});
			});
		}

		// Projekter -> Kontakt (MENU): double flip
		// Flip #1 reveals Om mig spread. Flip #2 reveals Kontakt spread. Then navigate.
		function ensureDoubleOverlay() {
			let overlay = document.querySelector('.projects-contact-double-transition');
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'projects-contact-double-transition';
				overlay.innerHTML = `
					<div class="pcd-turn" aria-hidden="true">
						<div class="pcd-under pcd-under--left">
							<iframe class="pcd-frame pcd-frame--left pcd-under-frame pcd-under-left--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="pcd-frame pcd-frame--left pcd-under-frame pcd-under-left--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="pcd-frame pcd-frame--left pcd-under-frame pcd-under-left--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="pcd-under pcd-under--right">
							<iframe class="pcd-frame pcd-frame--right pcd-under-frame pcd-under-right--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="pcd-frame pcd-frame--right pcd-under-frame pcd-under-right--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="pcd-frame pcd-frame--right pcd-under-frame pcd-under-right--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<div class="pcd-flip pcd-flip--1">
							<div class="pcd-flip-face pcd-flip-face--front">
								<iframe class="pcd-frame pcd-frame--right pcd-flip-front pcd-flip1-front--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right turning page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								<iframe class="pcd-frame pcd-frame--left pcd-flip-front pcd-flip1-front--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left turning page after mid)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="pcd-flip-face pcd-flip-face--back">
								<iframe class="pcd-frame pcd-frame--left pcd-flip-back pcd-flip1-back--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left on backface)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>

						<div class="pcd-flip pcd-flip--2">
							<div class="pcd-flip-face pcd-flip-face--front">
								<iframe class="pcd-frame pcd-frame--right pcd-flip-front pcd-flip2-front--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (right turning page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								<iframe class="pcd-frame pcd-frame--left pcd-flip-front pcd-flip2-front--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left turning page after mid)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="pcd-flip-face pcd-flip-face--back">
								<iframe class="pcd-frame pcd-frame--left pcd-flip-back pcd-flip2-back--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left on backface)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			return overlay;
		}

		function replaceProjectsIframesWithLiveClones(overlay) {
			if (!overlay) return;
			const srcContainer = document.querySelector('.brainstorm-container');
			if (!srcContainer) return;
			const frames = Array.from(overlay.querySelectorAll('iframe.pcd-frame')).filter((fr) => {
				const src = String(fr.getAttribute('src') || '');
				return src.indexOf('projects.html') !== -1;
			});
			frames.forEach((fr) => {
				const sheet = document.createElement('div');
				sheet.className = String(fr.className || '').replace(/\bpcd-frame\b/g, 'pcd-live-frame');
				sheet.setAttribute('aria-hidden', 'true');
				const page = document.createElement('div');
				page.className = 'pcd-live-page';
				page.appendChild(srcContainer.cloneNode(true));
				document.querySelectorAll('.right-margin').forEach((el) => {
					page.appendChild(el.cloneNode(true));
				});
				sheet.appendChild(page);
				fr.replaceWith(sheet);
			});
		}

		function startDoubleFlipToContact(targetHref, onComplete) {
			const body = document.body;
			if (body.classList.contains('projects-contact-flipping') && typeof onComplete !== 'function') return;
			const existing = document.querySelector('.projects-contact-double-transition');
			if (existing && !existing.classList.contains('is-preloading') && typeof onComplete !== 'function') return;

			try {
				const old = document.querySelector('.projects-contact-double-transition');
				// If we're preloading, reuse the overlay instead of removing it.
				if (old && !old.classList.contains('is-preloading')) old.remove();
			} catch {}

			const overlay = ensureDoubleOverlay();
			try { overlay.classList.remove('is-ready', 'stage-1', 'stage-2', 'is-turning-1', 'is-turning-2', 'swap1-mid', 'swap2-mid'); } catch {}
			try { overlay.classList.remove('is-preloading'); } catch {}
			if (typeof onComplete === 'function') {
				try { replaceProjectsIframesWithLiveClones(overlay); } catch {}
			}

			// Match JS fallback timers to this overlay's speed.
			const DOUBLE_MS = getCssVarMsFromEl(overlay, '--pageFlipMs', FLIP_MS);

			const flip1 = overlay.querySelector('.pcd-flip--1');
			const flip2 = overlay.querySelector('.pcd-flip--2');
			// Mark iframes as loaded (helps avoid a white/blank paint at mid).
			try {
				const frames = Array.from(overlay.querySelectorAll('iframe'));
				frames.forEach((fr) => {
					try {
						// Don't clear `is-loaded` here; we rely on preloading to avoid 1-frame blanks.
						fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true });
						// If already in cache, `load` may not fire again.
						try {
							const d = fr.contentDocument;
							if (d && (d.readyState === 'complete' || d.readyState === 'interactive')) {
								fr.classList.add('is-loaded');
							}
						} catch {}
					} catch {}
				});
			} catch {}

			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					// Stage 1 must be set before showing overlay (it controls which under pages display).
					try { overlay.classList.add('stage-1'); } catch {}

					// Show overlay immediately.
					try {
						overlay.classList.add('is-ready');
						overlay.style.transition = 'none';
						overlay.style.opacity = '1';
						void overlay.offsetHeight;
					} catch {}

					// Next frame: hide real page and start flip.
					requestAnimationFrame(() => {
						body.classList.add('projects-contact-double-active');
						body.classList.add('projects-contact-flipping');
						body.style.overflow = 'hidden';
						try { overlay.classList.add('is-turning-1'); } catch {}
						try { overlay.classList.add('swap1-under-right'); } catch {}
					});

					// Flip #1: swap at the middle seam (matches the drag feel).
					// For a right-page flipping LEFT, the seam is at rotateY(-90deg).
					(function scheduleFlip1MidSwapOnce() {
						let scheduled = false;
						function scheduleFromAnimationStart() {
							if (scheduled) return;
							scheduled = true;
							let done = false;
							const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
							const fallbackMs = Math.round(DOUBLE_MS * 0.5) + 40;
							function tick() {
								if (done) return;
								try {
									if (flip1 && window.getComputedStyle) {
										const ang = angleDegFromMatrix3d(window.getComputedStyle(flip1).transform);
										// 0 -> -180, seam at -90.
										if (typeof ang === 'number' && ang <= -90) {
											try { overlay.classList.add('swap1-mid'); } catch {}
											done = true;
											return;
										}
									}
								} catch {}
								const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
								if ((now - startAt) >= fallbackMs) {
									try { overlay.classList.add('swap1-mid'); } catch {}
									done = true;
									return;
								}
								requestAnimationFrame(tick);
							}
							requestAnimationFrame(tick);
						}
						try {
							if (flip1 && flip1.addEventListener) {
								flip1.addEventListener('animationstart', scheduleFromAnimationStart, { once: true });
							}
						} catch {}
						// Fallback: if animationstart doesn't fire, begin watching shortly after.
						window.setTimeout(() => { if (!scheduled) scheduleFromAnimationStart(); }, 140);
					})();

					function startSecondFlip() {
						try {
							overlay.classList.remove('stage-1', 'is-turning-1', 'swap1-mid', 'swap1-under-right');
							overlay.classList.add('stage-2', 'is-turning-2');
						} catch {}
						// Flip #2: swap the RIGHT under-page immediately at flip start (prevents a snap).
						try { overlay.classList.add('swap2-under-right'); } catch {}
						// Flip #2: swap at the middle seam (matches the drag feel).
						(function scheduleFlip2MidSwapOnce() {
							let scheduled = false;
							function scheduleFromAnimationStart() {
								if (scheduled) return;
								scheduled = true;
								let done = false;
								const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
								const fallbackMs = Math.round(DOUBLE_MS * 0.5) + 40;
								function tick() {
									if (done) return;
									try {
										if (flip2 && window.getComputedStyle) {
											const ang = angleDegFromMatrix3d(window.getComputedStyle(flip2).transform);
											// 0 -> -180, seam at -90.
											if (typeof ang === 'number' && ang <= -90) {
												try { overlay.classList.add('swap2-mid'); } catch {}
												done = true;
												return;
											}
										}
									} catch {}
									const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
									if ((now - startAt) >= fallbackMs) {
										try { overlay.classList.add('swap2-mid'); } catch {}
										done = true;
										return;
									}
									requestAnimationFrame(tick);
								}
								requestAnimationFrame(tick);
							}
							try {
								if (flip2 && flip2.addEventListener) {
									flip2.addEventListener('animationstart', scheduleFromAnimationStart, { once: true });
								}
							} catch {}
							window.setTimeout(() => { if (!scheduled) scheduleFromAnimationStart(); }, 140);
						})();
						if (typeof onComplete === 'function') {
							let finished = false;
							const finish = () => {
								if (finished) return;
								finished = true;
								try { onComplete(overlay); } catch {}
							};
							try {
								if (flip2) {
									flip2.addEventListener('animationend', (e) => {
										if (!e || e.target !== flip2) return;
										if (e.animationName && e.animationName !== 'pageRightToLeft') return;
										finish();
									});
								}
							} catch {}
							window.setTimeout(finish, DOUBLE_MS + 200);
						} else {
							navigateAfterFlip({ element: flip2, fallbackMs: FLIP_MS + NAV_MS, href: targetHref });
						}
					}

					try {
						if (flip1 && flip1.addEventListener) {
							flip1.addEventListener('animationend', startSecondFlip, { once: true });
						} else {
							window.setTimeout(startSecondFlip, DOUBLE_MS + 120);
						}
					} catch {
						window.setTimeout(startSecondFlip, DOUBLE_MS + 120);
					}

					// Hard fallback: start second flip even if animation events fail.
					window.setTimeout(() => {
						try { if (!overlay.classList.contains('stage-2')) startSecondFlip(); } catch {}
					}, DOUBLE_MS + 260);
				});
			});
		}

		try {
			window.mskPlayProjectsContactPages = function (onDone) {
				startDoubleFlipToContact(null, onDone);
			};
		} catch {}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			/* Telefon: leaf-chain — skip 12-iframe double-flip. */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (hrefAttr !== 'contact.html') return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			startDoubleFlipToContact(a.href);
		}, true);

		// Preload the double overlay (and its iframes) so the 2nd-half backface isn't blank.
		(function preloadDoubleOnce() {
			try {
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (document.documentElement.classList.contains('transition-preview')) return;
				const ov = ensureDoubleOverlay();
				ov.classList.add('is-preloading');
			} catch {}
		})();
	})();

	// Om mig -> Projekter: flip the LEFT page to the RIGHT side.
	(function initAboutToProjectsFlip() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/about.html') && !path.endsWith('about.html')) return;
		} catch {
			return;
		}

		const FLIP_MS = getPageFlipMs(4200);
		const NAV_MS = 140;

		function ensureOverlay() {
			let overlay = document.querySelector('.about-projects-transition');
			// If an old preloaded overlay exists from a previous version, rebuild it.
			try {
				if (overlay && !overlay.querySelector('.about-projects-turn__flip-backface')) {
					overlay.remove();
					overlay = null;
				}
			} catch {}
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'about-projects-transition';
				overlay.innerHTML = `
					<div class="about-projects-turn" aria-hidden="true">
						<div class="about-projects-turn__under about-projects-turn__under--left">
							<iframe class="about-projects-turn__frame about-projects-turn__frame--left about-projects-turn__under-frame about-projects-turn__under-frame--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="about-projects-turn__frame about-projects-turn__frame--left about-projects-turn__under-frame about-projects-turn__under-frame--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="about-projects-turn__under about-projects-turn__under--right">
							<iframe class="about-projects-turn__frame about-projects-turn__frame--right about-projects-turn__under-frame about-projects-turn__under-frame--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="about-projects-turn__frame about-projects-turn__frame--right about-projects-turn__under-frame about-projects-turn__under-frame--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<div class="about-projects-turn__flip">
							<div class="about-projects-turn__flip-face about-projects-turn__flip-face--front">
								<!-- Swap DESIGN on the FLIPPING page at mid (50%): About LEFT -> Projects RIGHT -->
								<div class="about-projects-turn__flip-surface about-projects-turn__flip-surface--about">
									<iframe class="about-projects-turn__frame about-projects-turn__frame--left about-projects-turn__flip-front about-projects-turn__flip-front--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left on turning page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								</div>
								<div class="about-projects-turn__flip-surface about-projects-turn__flip-surface--projects">
									<iframe class="about-projects-turn__frame about-projects-turn__frame--projects-right-on-flip about-projects-turn__flip-front about-projects-turn__flip-front--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right page on turning sheet after seam)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								</div>
							</div>
							<div class="about-projects-turn__flip-face about-projects-turn__flip-face--back">
								<iframe class="about-projects-turn__frame about-projects-turn__frame--projects-right-on-flip" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right page on flipped side)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<!-- Dedicated backface layer: keeps Projects RIGHT visible after mid (Safari-safe) -->
							<div class="about-projects-turn__flip-backface" aria-hidden="true">
								<iframe class="about-projects-turn__frame about-projects-turn__frame--projects-right-on-flip about-projects-turn__flip-backface-frame" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right page backface layer)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
			return overlay;
		}

		function prepOneFrame(fr) {
			try {
				if (!fr || !fr.contentDocument) return false;
				const doc = fr.contentDocument;
				doc.documentElement.classList.add('home-preview');
				doc.documentElement.classList.add('home-preview-reveal');
				fr.dataset.homePreviewReady = '1';
				// If we can access the document, it's same-origin. Mark as loaded
				// when readyState indicates it's already painted, so CSS opacity gates don't stay at 0.
				try {
					const rs = doc.readyState;
					if (rs && rs !== 'loading') fr.classList.add('is-loaded');
				} catch {}
				return true;
			} catch {
				return false;
			}
		}

		function markLoadedIfReady(fr) {
			try {
				if (!fr || fr.classList.contains('is-loaded')) return;
				const doc = fr.contentDocument;
				if (!doc) return;
				const rs = doc.readyState;
				if (rs && rs !== 'loading') fr.classList.add('is-loaded');
			} catch {}
		}

		function ensureLoadedSoon(fr, maxMs = 1800) {
			try {
				if (!fr || fr.classList.contains('is-loaded')) return;
				const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
				const tick = () => {
					try { markLoadedIfReady(fr); } catch {}
					if (fr.classList.contains('is-loaded')) return;
					const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
					if ((now - startAt) >= maxMs) return;
					requestAnimationFrame(tick);
				};
				requestAnimationFrame(tick);
			} catch {}
		}

		function startFlipToProjects(targetHref) {
			const body = document.body;
			if (body.classList.contains('about-projects-flipping')) return;
			const existing = document.querySelector('.about-projects-transition');
			if (existing && !existing.classList.contains('is-preloading')) return;

			try {
				const old = document.querySelector('.about-projects-transition');
				// If we're preloading, reuse the overlay instead of removing it.
				if (old && !old.classList.contains('is-preloading')) old.remove();
			} catch {}

			const overlay = ensureOverlay();
			overlay.classList.remove('swap-under-right', 'swap-under-left', 'swap-flip-mid');
			try { overlay.classList.remove('is-preloading'); } catch {}
			const frames = Array.from(overlay.querySelectorAll('iframe'));
			frames.forEach((fr) => {
				// If the iframe is already loaded (common when we preloaded the overlay),
				// mark it immediately so the turning sheet isn't blank in the 2nd half.
				markLoadedIfReady(fr);
				// And keep polling briefly, because preloaded iframes can miss the `load` event handler.
				ensureLoadedSoon(fr, 2200);
				// Always mark as loaded on iframe load (works even if contentDocument access is blocked).
				try {
					fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true });
				} catch {}
				if (!prepOneFrame(fr)) fr.addEventListener('load', () => prepOneFrame(fr), { once: true });
			});
			// We rely on CSS paper fallbacks while iframes load (no blank flashes),
			// so we can always swap to the Projekter design at the right time.
			const underLeftProjects = overlay.querySelector('.about-projects-turn__under--left .about-projects-turn__under-frame--projects');
			try {
				if (underLeftProjects) {
					// If preloaded, the load event may have already fired.
					markLoadedIfReady(underLeftProjects);
					ensureLoadedSoon(underLeftProjects, 2200);
					if (underLeftProjects.classList.contains('is-loaded')) overlay.classList.add('swap-under-left-ready');
					underLeftProjects.addEventListener('load', () => overlay.classList.add('swap-under-left-ready'), { once: true });
				}
			} catch {}

			// IMPORTANT: avoid a 1-frame "blank" by showing overlay first,
			// then hiding the real page.
			body.classList.remove('about-projects-flip-half');
			overlay.classList.remove('is-turning', 'swap-under-right', 'msk-phone-menu-paper-flip');
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			/* Telefon MENU: papir-peel (bladre) — ikke flad side-slide / rotateY-skæv. */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) {
				body.classList.add('about-projects-flip-active', 'about-projects-flipping');
				body.style.overflow = 'hidden';
				try {
					overlay.classList.add('is-ready', 'is-turning', 'swap-under-left', 'swap-under-left-ready', 'msk-phone-menu-paper-flip');
				} catch {}
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				/* Force reveal-lag: Projekter under Om mig-peelen (ellers blank/“mangler” midt i vendingen). */
				try {
					const underProj = overlay.querySelector('.about-projects-turn__under--left .about-projects-turn__under-frame--projects');
					const underAbout = overlay.querySelector('.about-projects-turn__under--left .about-projects-turn__under-frame--about');
					const underHost = overlay.querySelector('.about-projects-turn__under--left');
					if (underHost) {
						underHost.style.setProperty('opacity', '1', 'important');
						underHost.style.setProperty('visibility', 'visible', 'important');
						underHost.style.setProperty('z-index', '2', 'important');
					}
					if (underProj) {
						underProj.classList.add('is-loaded');
						underProj.style.setProperty('opacity', '1', 'important');
						underProj.style.setProperty('visibility', 'visible', 'important');
						underProj.style.setProperty('display', 'block', 'important');
						underProj.style.setProperty('left', '0px', 'important');
						underProj.style.setProperty('width', '100vw', 'important');
					}
					if (underAbout) underAbout.style.setProperty('opacity', '0', 'important');
				} catch (_) {}
				const flipPhone = overlay.querySelector('.about-projects-turn__flip');
				const beginPeel = () => {
					mskAnimatePhoneMenuPaperFlip(flipPhone, 1, Math.min(FLIP_MS, 900), () => {
						try { window.location.href = targetHref; } catch {}
					});
				};
				/* Kort vent hvis Projekter-iframe stadig loader — max ~280ms så peelen ikke føles træg. */
				try {
					const underProj = overlay.querySelector('.about-projects-turn__under--left .about-projects-turn__under-frame--projects');
					if (underProj && !underProj.classList.contains('is-loaded')) {
						let started = false;
						const go = () => {
							if (started) return;
							started = true;
							beginPeel();
						};
						underProj.addEventListener('load', () => {
							try { underProj.classList.add('is-loaded'); } catch (_) {}
							go();
						}, { once: true });
						window.setTimeout(go, 280);
						return;
					}
				} catch (_) {}
				beginPeel();
				return;
			}

			requestAnimationFrame(() => {
				// Show overlay first (avoid any "nothing visible" frame), then hide the real page.
				overlay.classList.add('is-ready');

				requestAnimationFrame(() => {
					body.classList.add('about-projects-flip-active');
					body.classList.add('about-projects-flipping');
					body.style.overflow = 'hidden';

					overlay.classList.add('is-turning');
					// Venstre under = Projekter med det samme (det der afsløres).
					try { overlay.classList.add('swap-under-left'); } catch {}
					// Timing tune (menu click): swap flipping sheet AFTER the visual seam.
					const SWAP_FRAC = 0.58;
					const SWAP_DEG = 105; // seam=90deg, slightly after
					// Swap the FLIPPING page design at the visual seam (middle),
					// so the 2nd half of the turning sheet shows Projekter RIGHT.
					(function scheduleMidSwap() {
						let done = false;
						function applySeamSwap() {
							overlay.classList.add('swap-flip-mid');
						}
						const flipEl = overlay.querySelector('.about-projects-turn__flip');
						if (!flipEl) {
							window.setTimeout(() => applySeamSwap(), Math.round(FLIP_MS * SWAP_FRAC));
							return;
						}
						const startWatcher = () => {
							const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
							const fallbackMs = Math.round(FLIP_MS * SWAP_FRAC) + 80;
							const tick = () => {
								if (done) return;
								try {
									const ang = angleDegFromMatrix3d(window.getComputedStyle(flipEl).transform);
									// CSS rotateY can report +/- degrees depending on matrix convention.
									// Trigger after the seam once we reach ~105deg in either direction.
									if (typeof ang === 'number' && Math.abs(ang) >= SWAP_DEG) {
										done = true;
										applySeamSwap();
										return;
									}
								} catch {}
								const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
								if ((now - startAt) >= fallbackMs) {
									done = true;
									applySeamSwap();
									return;
								}
								requestAnimationFrame(tick);
							};
							requestAnimationFrame(tick);
						};
						try {
							flipEl.addEventListener('animationstart', startWatcher, { once: true });
							// If `animationstart` is missed, start shortly after.
							window.setTimeout(() => { if (!done) startWatcher(); }, 120);
						} catch {
							window.setTimeout(() => applySeamSwap(), Math.round(FLIP_MS * SWAP_FRAC));
						}
					})();
					// Keep OM MIG visible on the RIGHT page until the turning sheet covers it.
					// Then swap the right under-page to Projekter.
					window.setTimeout(() => {
						overlay.classList.add('swap-under-right');
					}, Math.round(FLIP_MS * 0.88));
				});
			});

			// No mid-flip swap needed: both faces are Projekter right page.

			const flipEl = overlay && overlay.querySelector ? overlay.querySelector('.about-projects-turn__flip') : null;
			navigateAfterFlip({ element: flipEl, fallbackMs: FLIP_MS + NAV_MS, href: targetHref });
		}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (hrefAttr !== 'projects.html') return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			startFlipToProjects(a.href);
		}, true);

		// Preload the overlay (and its iframes) to avoid a brief "no design" flash.
		(function preloadOnce() {
			try {
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (document.documentElement.classList.contains('transition-preview')) return;
				const ov = ensureOverlay();
				ov.classList.add('is-preloading');
			} catch {}
		})();

		// Drag-to-turn (Om mig -> Projekter) from bottom-left corner.
		(function initAboutToProjectsDrag() {
			const DRAG_CLASS = 'about-projects-dragging';
			const COMPLETE_THRESHOLD = 0.5; // only commit after passing the middle
			// Om mig stays on the sheet until it has turned past the middle.
			const DRAG_PX = Math.max(260, Math.min(520, Math.round((mskViewportSize().w || window.innerWidth) * 0.38)));

			let handle = null;
			let dragging = false;
			let startX = 0;
			let progress = 0;
			let rafId = 0;

			function clamp01(x) { return Math.max(0, Math.min(1, x)); }
			function ensureHandle() {
				if (handle && document.body.contains(handle)) return handle;
				handle = document.createElement('div');
				handle.className = 'page-turn-handle page-turn-handle--left';
				handle.setAttribute('aria-hidden', 'true');
				document.body.appendChild(handle);
				try { mskSizePaperHandles(); } catch {}
				return handle;
			}

			function udmaerkelserNavDesignSwapX(fallbackVw) {
				try {
					const a = document.querySelector('.navbar a[href*="#udmaerkelser"]');
					if (a) {
						const r = a.getBoundingClientRect();
						if (r.width > 0) {
							return (r.left + r.right) * 0.5;
						}
					}
				} catch {}
				return (typeof fallbackVw === 'number' ? fallbackVw : (mskViewportSize().w || window.innerWidth)) * 0.5;
			}

			function setProgress(p, x, seamX, flipEl, overlay) {
				progress = clamp01(p);
				const angle = 180 * progress;
				try {
					if (flipEl && !mskPaintPaperDrag(flipEl, progress, 1)) {
						flipEl.style.animation = 'none';
						flipEl.style.transition = 'none';
						flipEl.style.transform = `rotateY(${angle}deg)`;
					}
				} catch {}

				try {
					if (overlay) {
						const vw = mskViewportSize().w || window.innerWidth || 1;
						const udmX = udmaerkelserNavDesignSwapX(vw);
						const hasX = (typeof x === 'number' && isFinite(x));
						// The turning sheet is Om mig until it crosses the middle.
						// Waiting for the Udmærkelser link kept the old page on the fold too long.
						let desktopFine = false;
						let tabletFold = false;
						try {
							desktopFine = !!(window.matchMedia && window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches);
							tabletFold = !!(typeof mskIsComputerLikeFoldViewport === 'function' && mskIsComputerLikeFoldViewport());
						} catch {}
						const computerLike = desktopFine || tabletFold;
						// Lidt før midten, så Projekter-designet ikke først “dukker op” sent i trækket.
						const pastMid = hasX ? (x >= seamX * 0.72) : (progress >= 0.32);
						const pastUdm = hasX && (x >= udmX) && (progress >= 0.32);
						if (computerLike ? pastMid : pastUdm) overlay.classList.add('swap-flip-mid');
						else overlay.classList.remove('swap-flip-mid');

						// The sheet being pulled is what becomes the right page.
						// The page behind it stays until that sheet has landed.
						if (computerLike ? progress >= 0.97 : progress >= 0.88) overlay.classList.add('swap-under-right');
						else overlay.classList.remove('swap-under-right');

						// Venstre under = Projekter så snart peelen åbner (det der revealed).
						if (progress > 0) overlay.classList.add('swap-under-left');
						else overlay.classList.remove('swap-under-left');
					}
				} catch {}
			}

			function cleanup(overlay, flipEl) {
				dragging = false;
				if (rafId) cancelAnimationFrame(rafId);
				rafId = 0;
				try {
					const c = document.querySelector('.msk-about-projects-drag-catcher');
					if (c) c.remove();
				} catch (_) {}
				try { document.body.classList.remove(DRAG_CLASS, 'about-projects-flip-active', 'about-projects-flipping'); } catch {}
				try { document.body.style.overflow = ''; } catch {}
				mskParkPageTurnOverlay(overlay, flipEl);
				try {
					if (flipEl) {
						flipEl.style.transition = '';
						flipEl.style.animation = '';
						flipEl.style.transform = '';
					}
				} catch {}
			}

			function startDrag(e) {
				if (dragging) return;
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (typeof mskPointerHitsNavChrome === 'function' && mskPointerHitsNavChrome(e)) return;
				if (!e || e.button !== 0) return;
				if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
				e.preventDefault();

				dragging = true;
				// Lidt slack så første højre-pixel åbner peelen (undgå “død” start på trackpad/iPad).
				startX = e.clientX - (mskIsFingerTablet() ? 18 : 0);

				const body = document.body;
				body.classList.add('about-projects-flip-active', 'about-projects-flipping', DRAG_CLASS);
				body.style.overflow = 'hidden';

				// Genbrug snap/preload-overlay — fjern den ikke (ellers nulstilles folden midt i grebet).
				let overlay = document.querySelector('.about-projects-transition');
				try {
					if (overlay) {
						overlay.classList.remove('msk-snap-hover', 'is-preloading');
						overlay.style.clipPath = '';
						overlay.style.opacity = '';
						overlay.style.transition = '';
					} else {
						overlay = ensureOverlay();
					}
				} catch {
					overlay = ensureOverlay();
				}
				try { overlay.classList.remove('swap-flip-mid', 'swap-under-right', 'swap-under-left'); } catch {}
				overlay.classList.add('is-ready', 'is-turning');
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				// Ensure we mark frames as loaded during drag too (so CSS can fade them in).
				try {
					const frames = Array.from(overlay.querySelectorAll('iframe'));
					frames.forEach((fr) => {
						try { fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true }); } catch {}
						if (!prepOneFrame(fr)) fr.addEventListener('load', () => prepOneFrame(fr), { once: true });
					});
				} catch {}
				const flipEl = overlay.querySelector('.about-projects-turn__flip');
				if (flipEl) {
					flipEl._mskPaperCornerY = null;
					flipEl._mskHoldFx = null;
					flipEl._mskPaperSideBand = false;
					flipEl._mskPaperTouch = null;
					try {
						if (typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()) {
							flipEl._mskPaperEdgeDrag = false;
						}
					} catch (_) {}
					try {
						const curl = flipEl._mskLiveCurl;
						if (curl && curl.front) curl.front.style.removeProperty('opacity');
					} catch {}
				}
				try { mskPaperNotePointer(flipEl, e); } catch {}

				const catcher = document.createElement('div');
				catcher.className = 'msk-about-projects-drag-catcher';
				catcher.setAttribute('aria-hidden', 'true');
				catcher.style.cssText = 'position:fixed;inset:0;z-index:100000;background:transparent;pointer-events:auto;touch-action:none;';
				try { document.body.appendChild(catcher); } catch (_) {}
				try { catcher.setPointerCapture && catcher.setPointerCapture(e.pointerId); } catch (_) {}

				function onMove(ev) {
					if (!dragging) return;
					const x = (ev && typeof ev.clientX === 'number') ? ev.clientX : startX;
					const vw = mskViewportSize().w || window.innerWidth || 1;
					const seamX = vw * 0.5;
					let onePage = false;
					try {
						onePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
					} catch (_) {}

					let p = 0;
					if (onePage) {
						/* Phone LS: fuld bredde + ease — kan trækkes helt ud (ikke stop midt). */
						const rightEdge = Math.min(vw - 8, vw * 0.96);
						if (x <= startX) p = 0;
						else p = Math.min(1, (x - startX) / Math.max(1, rightEdge - startX));
						p = mskPhoneLsPeelEase(p);
					} else if (x <= startX) {
						p = 0;
					} else if (x <= seamX) {
						const denom = Math.max(1, (seamX - startX));
						p = ((x - startX) / denom) * 0.5;
					} else {
						p = 0.5 + ((x - seamX) / Math.max(1, (vw - seamX))) * 0.5;
					}
					if (mskIsTabletPaperDrag()) {
						mskPaperNotePointer(flipEl, ev);
						setProgress(p, x, seamX, flipEl, overlay);
					} else if (!rafId) {
						rafId = requestAnimationFrame(() => {
							rafId = 0;
							setProgress(p, x, seamX, flipEl, overlay);
						});
					}
				}

				// Mal peelen med det samme ved pointerdown (ikke vent på første move).
				try { onMove(e); } catch {}

				function onUp(ev) {
					try {
						if (ev) {
							ev.preventDefault();
							ev.stopPropagation();
						}
					} catch {}
					try {
						if (catcher && catcher.parentNode) catcher.remove();
					} catch (_) {}
					window.removeEventListener('pointermove', onMove, true);
					window.removeEventListener('pointerup', onUp, true);
					window.removeEventListener('pointercancel', onUp, true);

					const paperRel = mskPaperDragRelease(flipEl, 1, progress, (info) => {
						// Park først når settle er færdig — ellers kan flap/clip blive hængende (hvidt hul).
						if (info && !info.complete) cleanup(overlay, flipEl);
					});
					const shouldComplete = paperRel ? paperRel.complete : (progress >= COMPLETE_THRESHOLD);
					if (!shouldComplete) {
						try {
							if (flipEl && !paperRel) {
								flipEl.style.transition = 'transform 260ms cubic-bezier(.2,.9,.2,1)';
								flipEl.style.transform = 'rotateY(0deg)';
							}
						} catch {}
						if (!paperRel) window.setTimeout(() => cleanup(overlay, flipEl), 280);
						return;
					}

					mskArmPageTurnGhostClickGuard(520);

					try {
						if (flipEl && !paperRel) {
							const ease = getPageFlipEase('cubic-bezier(.42,0,.58,1)');
							const remaining = Math.max(0, 1 - progress);
							const finishMs = Math.round(Math.max(420, Math.min(FLIP_MS, FLIP_MS * remaining)));
							flipEl.style.transition = `transform ${finishMs}ms ${ease}`;
							flipEl.style.transform = 'rotateY(180deg)';
						}
						overlay.classList.add('swap-under-right');
						// Ensure the flipping page design is swapped once we're committed past the middle.
						overlay.classList.add('swap-flip-mid');
					} catch {}
					window.setTimeout(() => { window.location.href = 'projects.html'; }, Math.round(Math.max(520, Math.min(FLIP_MS + 140, (FLIP_MS * (1 - progress)) + 260))));
				}

				window.addEventListener('pointermove', onMove, true);
				window.addEventListener('pointerup', onUp, true);
				window.addEventListener('pointercancel', onUp, true);
			}

			const h = ensureHandle();
			try {
				h.addEventListener('pointerdown', (e) => {
					/* Telefon CV-side: venstre kant bladrer tilbage til bio, ikke til Projekter. */
					try {
						if (typeof mskIsAboutPhonePortraitBioCv === 'function' && mskIsAboutPhonePortraitBioCv()) {
							if (document.documentElement.classList.contains('msk-about-phone-cv')) return;
						}
					} catch (_) {}
					try { h.setPointerCapture && h.setPointerCapture(e.pointerId); } catch {}
					startDrag(e);
				});
			} catch {}
		})();
	})();

	// Om mig -> Kontakt: flip the RIGHT page to the LEFT side (same movement as other page turns).
	(function initAboutToContactFlip() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/about.html') && !path.endsWith('about.html')) return;
		} catch {
			return;
		}

		const FLIP_MS = getPageFlipMs(4200);
		const NAV_MS = 140;

		function ensureOverlay() {
			let overlay = document.querySelector('.about-contact-transition');
			/* Telefon: bladre fra CV-siden — about-iframes skal vise CV, ikke bio */
			let aboutSrc = `about.html?preview=1&v=${window.mskAssetV || ''}`;
			try {
				if (document.documentElement.classList.contains('msk-about-phone-cv')) {
					aboutSrc = `about.html?preview=1&phonePage=cv&v=${window.mskAssetV || ''}`;
				}
			} catch (_) {}
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'about-contact-transition';
				overlay.innerHTML = `
					<div class="about-contact-turn" aria-hidden="true">
						<div class="about-contact-turn__under about-contact-turn__under--left">
							<iframe class="about-contact-turn__frame about-contact-turn__frame--left about-contact-turn__under-frame about-contact-turn__under-frame--about" src="${aboutSrc}" title="Om mig (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="about-contact-turn__frame about-contact-turn__frame--left about-contact-turn__under-frame about-contact-turn__under-frame--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="about-contact-turn__under about-contact-turn__under--right">
							<iframe class="about-contact-turn__frame about-contact-turn__frame--right about-contact-turn__under-frame about-contact-turn__under-frame--about" src="${aboutSrc}" title="Om mig (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="about-contact-turn__frame about-contact-turn__frame--right about-contact-turn__under-frame about-contact-turn__under-frame--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<div class="about-contact-turn__flip">
							<div class="about-contact-turn__flip-face about-contact-turn__flip-face--front">
								<!-- Front of turning sheet: Om mig RIGHT page -->
								<iframe class="about-contact-turn__frame about-contact-turn__frame--right about-contact-turn__flip-front about-contact-turn__flip-front--about" src="${aboutSrc}" title="Om mig (right on turning page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								<!-- Safety swap: after mid, force Kontakt LEFT design on the turning sheet (matches Projekter -> Kontakt pattern) -->
								<iframe class="about-contact-turn__frame about-contact-turn__frame--left about-contact-turn__flip-front about-contact-turn__flip-front--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left on turning page after seam)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="about-contact-turn__flip-face about-contact-turn__flip-face--back">
								<iframe class="about-contact-turn__frame about-contact-turn__frame--left about-contact-turn__flip-back" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left on backface)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			} else {
				try {
					overlay.querySelectorAll('iframe.about-contact-turn__under-frame--about, iframe.about-contact-turn__flip-front--about').forEach((fr) => {
						if (fr.getAttribute('src') !== aboutSrc) fr.setAttribute('src', aboutSrc);
					});
				} catch (_) {}
			}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
			return overlay;
		}

		function startFlipToContact(targetHref) {
			const body = document.body;
			if (body.classList.contains('about-contact-flipping')) return;
			const existing = document.querySelector('.about-contact-transition');
			if (existing && !existing.classList.contains('is-preloading')) return;

			try {
				const old = document.querySelector('.about-contact-transition');
				// If we're preloading, reuse the overlay instead of removing it.
				if (old && !old.classList.contains('is-preloading')) old.remove();
			} catch {}

			const overlay = ensureOverlay();
			overlay.classList.remove('swap-under-right', 'swap-under-left', 'swap-flip-mid', 'msk-phone-menu-paper-flip');
			try { overlay.classList.remove('is-preloading'); } catch {}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			body.classList.add('about-contact-flip-active');
			body.classList.add('about-contact-flipping');
			body.style.overflow = 'hidden';
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			const flipPhone = overlay && overlay.querySelector ? overlay.querySelector('.about-contact-turn__flip') : null;

			/* Telefon MENU CV→Kontakt: papir-peel (ikke gammel CSS rotateY). */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) {
				try { mskPhonePeelNavLock(true); } catch (_) {}
				try {
					overlay.classList.add('is-ready', 'is-turning', 'swap-under-right', 'msk-phone-menu-paper-flip');
				} catch {}
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				mskAnimatePhoneMenuPaperFlip(flipPhone, -1, Math.min(FLIP_MS, 900), () => {
					try { window.location.href = targetHref; } catch {}
				});
				return;
			}

			// Make overlay visible BEFORE hiding the current page (prevents a 1-frame blank flash).
			try { overlay.classList.add('is-ready'); } catch {}

			// Show overlay before hiding the page to avoid a blink.
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					overlay.classList.add('is-ready');
					requestAnimationFrame(() => {
						overlay.classList.add('is-turning');
					});
				});
			});

			// As soon as the flip begins, the right side is covered, so we can swap it underneath.
			window.setTimeout(() => {
				overlay.classList.add('swap-under-right');
			}, 60);

			// Seam swap MUST match the real 90deg seam (easing makes time-based 50% snap).
			(function watchSeamOnce() {
				let done = false;
				let turningStartedAt = null;
				// Delay the visible swap slightly AFTER the middle for a smoother read.
				const fallbackMs = Math.round(FLIP_MS * 0.58) + 28;
				function tick() {
					if (done) return;
					// The watcher can start before `.is-turning` is applied (menu click path).
					// Keep polling until the flip actually starts, otherwise we never swap.
					if (!overlay.classList.contains('is-turning')) {
						requestAnimationFrame(tick);
						return;
					}
					try {
						if (turningStartedAt == null) {
							turningStartedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
						}
						const flipEl = overlay.querySelector('.about-contact-turn__flip');
						if (flipEl && window.getComputedStyle) {
							const ang = angleDegFromMatrix3d(window.getComputedStyle(flipEl).transform);
							// About -> Contact flips right page left: 0 -> -180, seam at -90.
							// Swap a little after the seam (<= -105deg) to avoid looking "too quick".
							if (typeof ang === 'number' && ang <= -105) {
								// Only swap the FLIPPING page design at the seam.
								// Keep the LEFT under-page as "Om mig" until it is covered by the turning sheet.
								overlay.classList.add('swap-flip-mid');
								done = true;
								return;
							}
						}
					} catch {}
					const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
					const base = (turningStartedAt == null) ? now : turningStartedAt;
					if ((now - base) >= fallbackMs) {
						try { overlay.classList.add('swap-flip-mid'); } catch {}
						done = true;
						return;
					}
					requestAnimationFrame(tick);
				}
				requestAnimationFrame(tick);
			})();

			// Venstre under først når arket næsten er landet (den trukne side definerer indtil da).
			(function watchLateUnderLeftOnce() {
				let done = false;
				let turningStartedAt = null;
				const fallbackMs = Math.round(FLIP_MS * 0.96);
				function tick() {
					if (done) return;
					if (!overlay.classList.contains('is-turning')) {
						requestAnimationFrame(tick);
						return;
					}
					try {
						if (turningStartedAt == null) {
							turningStartedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
						}
						const flipEl = overlay.querySelector('.about-contact-turn__flip');
						if (flipEl && window.getComputedStyle) {
							const ang = angleDegFromMatrix3d(window.getComputedStyle(flipEl).transform);
							// Næsten færdigvendt (-175°) — ikke tidligere, så bagsiden ikke skifter midt i trækket.
							if (typeof ang === 'number' && ang <= -175) {
								overlay.classList.add('swap-under-left');
								done = true;
								return;
							}
						}
					} catch {}
					const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
					const base = (turningStartedAt == null) ? now : turningStartedAt;
					if ((now - base) >= fallbackMs) {
						try { overlay.classList.add('swap-under-left'); } catch {}
						done = true;
						return;
					}
					requestAnimationFrame(tick);
				}
				requestAnimationFrame(tick);
			})();

			const flipEl = overlay && overlay.querySelector ? overlay.querySelector('.about-contact-turn__flip') : null;
			navigateAfterFlip({ element: flipEl, fallbackMs: FLIP_MS + NAV_MS, href: targetHref });
		}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (hrefAttr !== 'contact.html') return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			startFlipToContact(a.href);
		}, true);

		// Preload the overlay (and its iframes) to avoid a brief "no design" flash.
		(function preloadOnce() {
			try {
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (document.documentElement.classList.contains('transition-preview')) return;
				const ov = ensureOverlay();
				ov.classList.add('is-preloading');
			} catch {}
		})();

		// Drag-to-turn (Om mig -> Kontakt) from bottom-right corner.
		(function initAboutToContactDrag() {
			const DRAG_CLASS = 'about-contact-dragging';
			const COMPLETE_THRESHOLD = 0.5; // only commit after passing the middle
			const DRAG_PX = Math.max(260, Math.min(520, Math.round((mskViewportSize().w || window.innerWidth) * 0.38)));

			let handle = null;
			let dragging = false;
			let startX = 0;
			let progress = 0;
			let rafId = 0;

			function clamp01(x) { return Math.max(0, Math.min(1, x)); }
			function ensureHandle() {
				if (handle && document.body.contains(handle)) return handle;
				handle = document.createElement('div');
				handle.className = 'page-turn-handle page-turn-handle--right';
				handle.setAttribute('aria-hidden', 'true');
				document.body.appendChild(handle);
				try { mskSizePaperHandles(); } catch {}
				return handle;
			}

			function setProgress(p, x, seamX, flipEl, overlay) {
				progress = clamp01(p);
				const angle = -180 * progress;
				try {
					if (flipEl && !mskPaintPaperDrag(flipEl, progress, -1)) {
						flipEl.style.animation = 'none';
						flipEl.style.transition = 'none';
						flipEl.style.transform = `rotateY(${angle}deg)`;
					}
				} catch {}

				try {
					if (overlay) {
						const portraitOne = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
						if (portraitOne) {
							/* Portræt one-page: Kontakt under fra første træk (reveal-hul = under--right). */
							if (progress > 0) overlay.classList.add('swap-under-right');
							else overlay.classList.remove('swap-under-right');
							overlay.classList.remove('swap-flip-mid', 'swap-under-left');
						} else {
							// Next page stays covered until the sheet has turned past the middle.
							if (progress >= 0.5) overlay.classList.add('swap-under-right');
							else overlay.classList.remove('swap-under-right');

							// Flipping sheet: swap exactly at the middle seam while dragging.
							// For a RIGHT->LEFT drag, "past middle" means cursor has crossed to the left side of the seam.
							const cursorPastMiddle = (typeof x === 'number' && typeof seamX === 'number') ? (x <= seamX) : (progress >= 0.5);
							if (progress >= 0.5 && cursorPastMiddle) overlay.classList.add('swap-flip-mid');
							else overlay.classList.remove('swap-flip-mid');

							// Venstre under først når den trukne side næsten er landet —
							// ellers skifter bagsiden til Kontakt for tidligt midt i trækket.
							if (progress >= 0.97) overlay.classList.add('swap-under-left');
							else overlay.classList.remove('swap-under-left');
						}
					}
				} catch {}
			}

			function cleanup(overlay, flipEl) {
				dragging = false;
				if (rafId) cancelAnimationFrame(rafId);
				rafId = 0;
				try {
					const c = document.querySelector('.msk-about-contact-drag-catcher');
					if (c) c.remove();
				} catch (_) {}
				try { document.body.classList.remove(DRAG_CLASS, 'about-contact-flip-active', 'about-contact-flipping'); } catch {}
				try { document.body.style.overflow = ''; } catch {}
				mskParkPageTurnOverlay(overlay, flipEl);
				try {
					if (flipEl) {
						flipEl.style.transition = '';
						flipEl.style.animation = '';
						flipEl.style.transform = '';
					}
				} catch {}
			}

			function startDrag(e) {
				if (dragging) return;
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (typeof mskPointerHitsNavChrome === 'function' && mskPointerHitsNavChrome(e)) return;
				if (!e || e.button !== 0) return;
				if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
				e.preventDefault();

				dragging = true;
				startX = e.clientX;

				const body = document.body;
				body.classList.add('about-contact-flip-active', 'about-contact-flipping', DRAG_CLASS);
				body.style.overflow = 'hidden';

				try {
					const old = document.querySelector('.about-contact-transition');
					if (old) old.remove();
				} catch {}

				const overlay = ensureOverlay();
				overlay.classList.add('is-ready', 'is-turning');
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				const flipEl = overlay.querySelector('.about-contact-turn__flip');
				if (flipEl) {
					flipEl._mskPaperCornerY = null;
					flipEl._mskHoldFx = null;
					flipEl._mskPaperSideBand = false;
					flipEl._mskPaperTouch = null;
					/* One-page: start i hjørne — undgå midt-kant der limer peelen for tidligt */
					try {
						if (typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()) {
							flipEl._mskPaperEdgeDrag = false;
						}
					} catch (_) {}
				}
				try { mskPaperNotePointer(flipEl, e); } catch {}

				/* Full-screen catcher: ellers mister peelen pointer midt over iframes/polaroid */
				const catcher = document.createElement('div');
				catcher.className = 'msk-about-contact-drag-catcher';
				catcher.setAttribute('aria-hidden', 'true');
				catcher.style.cssText = 'position:fixed;inset:0;z-index:100000;background:transparent;pointer-events:auto;touch-action:none;';
				try { document.body.appendChild(catcher); } catch (_) {}
				try { catcher.setPointerCapture && catcher.setPointerCapture(e.pointerId); } catch (_) {}

				function onMove(ev) {
					if (!dragging) return;
					const x = (ev && typeof ev.clientX === 'number') ? ev.clientX : startX;
					const vw = mskViewportSize().w || window.innerWidth || 1;
					const seamX = vw * 0.5;
					let onePage = false;
					try {
						onePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
					} catch (_) {}

					let p = 0;
					if (onePage) {
						/* One-page (phone LS): fuld bredde + ease = langsom venstre-peel-feel. */
						const leftEdge = Math.max(8, vw * 0.04);
						if (x >= startX) p = 0;
						else p = Math.min(1, (startX - x) / Math.max(1, startX - leftEdge));
						p = mskPhoneLsPeelEase(p);
					} else if (x >= startX) {
						p = 0;
					} else if (x >= seamX) {
						const denom = Math.max(1, (startX - seamX));
						p = ((startX - x) / denom) * 0.5;
					} else {
						p = 0.5 + ((seamX - x) / Math.max(1, seamX)) * 0.5;
					}
					if (mskIsTabletPaperDrag()) {
						mskPaperNotePointer(flipEl, ev);
						setProgress(p, x, seamX, flipEl, overlay);
					} else if (!rafId) {
						rafId = requestAnimationFrame(() => {
							rafId = 0;
							setProgress(p, x, seamX, flipEl, overlay);
						});
					}
				}

				function onUp(ev) {
					try {
						if (ev) {
							ev.preventDefault();
							ev.stopPropagation();
						}
					} catch {}
					try {
						if (catcher && catcher.parentNode) catcher.remove();
					} catch (_) {}
					window.removeEventListener('pointermove', onMove, true);
					window.removeEventListener('pointerup', onUp, true);
					window.removeEventListener('pointercancel', onUp, true);

					const paperRel = mskPaperDragRelease(flipEl, -1, progress, (info) => {
						if (info && !info.complete) cleanup(overlay, flipEl);
					});
					const shouldComplete = paperRel ? paperRel.complete : (progress >= COMPLETE_THRESHOLD);
					if (!shouldComplete) {
						try {
							if (flipEl && !paperRel) {
								flipEl.style.transition = 'transform 260ms cubic-bezier(.2,.9,.2,1)';
								flipEl.style.transform = 'rotateY(0deg)';
							}
						} catch {}
						if (!paperRel) window.setTimeout(() => cleanup(overlay, flipEl), 280);
						return;
					}

					mskArmPageTurnGhostClickGuard(520);

					let finishMs = 520;
					try {
						if (flipEl && !paperRel) {
							const ease = getPageFlipEase('cubic-bezier(.42,0,.58,1)');
							const remaining = Math.max(0, 1 - progress);
							finishMs = Math.round(Math.max(420, Math.min(FLIP_MS, FLIP_MS * remaining)));
							flipEl.style.transition = `transform ${finishMs}ms ${ease}`;
							flipEl.style.transform = 'rotateY(-180deg)';
						}
						overlay.classList.add('swap-under-right');

						// If the user releases right after passing the middle, we still need to swap the turning-sheet design
						// during the finishing animation (pointermove events stop after pointerup).
						const SWAP_P = 0.50; // exactly at the middle
						if (progress >= SWAP_P) {
							overlay.classList.add('swap-flip-mid');
						} else {
							const remainingP = Math.max(0.0001, 1 - progress);
							const untilSwapP = Math.max(0, SWAP_P - progress);
							const delayMs = Math.round(Math.max(0, Math.min(finishMs, finishMs * (untilSwapP / remainingP))));
							window.setTimeout(() => {
								try { overlay.classList.add('swap-flip-mid'); } catch {}
							}, delayMs);
						}

						// Venstre under først helt til sidst i finish — den trukne side definerer indtil da.
						window.setTimeout(() => {
							try { overlay.classList.add('swap-under-left'); } catch {}
						}, Math.round(Math.max(0, finishMs * 0.96)));
					} catch {}
					window.setTimeout(() => { window.location.href = 'contact.html'; }, Math.round(Math.max(520, Math.min(FLIP_MS + 140, (FLIP_MS * (1 - progress)) + 260))));
				}

				window.addEventListener('pointermove', onMove, true);
				window.addEventListener('pointerup', onUp, true);
				window.addEventListener('pointercancel', onUp, true);
			}

			const h = ensureHandle();
			try {
				h.addEventListener('pointerdown', (e) => {
					/* Telefon: fra bio bladrer højre kant først til CV — Kontakt først når CV er aktiv. */
					try {
						if (typeof mskIsAboutPhonePortraitBioCv === 'function' && mskIsAboutPhonePortraitBioCv()) {
							if (!document.documentElement.classList.contains('msk-about-phone-cv')) return;
						}
					} catch (_) {}
					try { h.setPointerCapture && h.setPointerCapture(e.pointerId); } catch {}
					startDrag(e);
				});
			} catch {}
		})();
	})();

	/** Telefon Om mig: bio/CV som to sider — MENU bladrer med paper-peel (ingen kant-træk). */
	function mskIsAboutPhonePortraitBioCv() {
		try {
			if (!document.body || !document.body.classList.contains('about-sketchbook-page')) return false;
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return true;
			if (window.matchMedia && (
				window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches ||
				window.matchMedia('(max-width: 640px) and (max-aspect-ratio: 1/1)').matches
			)) return true;
			if (document.documentElement.classList.contains('phone-portrait-zoom-stable')) return true;
			return !!(typeof mskIsProjectsPhonePortraitViewport === 'function' && mskIsProjectsPhonePortraitViewport());
		} catch (_) {
			return false;
		}
	}

	(function initAboutBioCvPhonePages() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/about.html') && !path.endsWith('about.html')) return;
		} catch {
			return;
		}
		try {
			const qs = (window.location.search || '').toLowerCase();
			if (qs.includes('preview=1') || qs.includes('phonepage=')) return;
		} catch {}

		let animating = false;

		function onPhone() {
			return !!(typeof mskIsAboutPhonePortraitBioCv === 'function' && mskIsAboutPhonePortraitBioCv());
		}
		function isCv() {
			return document.documentElement.classList.contains('msk-about-phone-cv');
		}
		function setCv(on) {
			document.documentElement.classList.toggle('msk-about-phone-cv', !!on);
			try {
				if (on) {
					const hash = (location.hash || '').toLowerCase();
					if (hash !== '#cv' && hash !== '#udmaerkelser') {
						history.replaceState(null, '', location.pathname + location.search + '#cv');
					}
					const right = document.querySelector('.about-sketchbook__page--right');
					if (right) right.scrollTop = 0;
				} else if ((location.hash || '').toLowerCase() === '#cv' || (location.hash || '').toLowerCase() === '#udmaerkelser') {
					history.replaceState(null, '', location.pathname + location.search);
					const left = document.querySelector('.about-sketchbook__page--left');
					if (left) left.scrollTop = 0;
				}
			} catch {}
		}

		/* NO iframes — nested about.html crashes Mobile Safari. */
		function cloneAboutPage(side) {
			const sel = side === 'cv'
				? '.about-sketchbook__page--right'
				: '.about-sketchbook__page--left';
			const src = document.querySelector(sel);
			const host = document.createElement('div');
			host.className = 'about-biocv-page-clone about-biocv-page-clone--' + side;
			try { mskApplyBlankLinedPaper(host); } catch (_) {
				host.style.background = '#f5f5f0';
			}
			if (!src) return host;
			const clone = src.cloneNode(true);
			clone.classList.add('about-biocv-page-clone__sheet');
			clone.removeAttribute('id');
			clone.setAttribute('aria-hidden', 'true');
			clone.style.setProperty('position', 'absolute', 'important');
			clone.style.setProperty('inset', '0', 'important');
			clone.style.setProperty('width', '100%', 'important');
			clone.style.setProperty('height', '100%', 'important');
			clone.style.setProperty('visibility', 'visible', 'important');
			clone.style.setProperty('opacity', '1', 'important');
			clone.style.setProperty('pointer-events', 'none', 'important');
			clone.style.setProperty('display', 'block', 'important');
			clone.style.setProperty('z-index', '1', 'important');
			clone.style.setProperty('overflow', 'hidden', 'important');
			try {
				clone.querySelectorAll('a, button, iframe, script, video, .page-turn-handle').forEach((n) => {
					try { n.remove(); } catch (_) {}
				});
			} catch (_) {}
			host.appendChild(clone);
			return host;
		}

		function ensureOverlay(toCv) {
			let overlay = document.querySelector('.about-biocv-transition');
			if (overlay) {
				try { overlay.remove(); } catch (_) {}
			}
			overlay = document.createElement('div');
			overlay.className = 'about-biocv-transition';
			overlay.innerHTML =
				'<div class="about-biocv-turn" aria-hidden="true">' +
					'<div class="about-biocv-under"></div>' +
					'<div class="about-biocv-turn__flip">' +
						'<div class="about-biocv-turn__flip-face about-biocv-turn__flip-face--front about-biocv-flip-front"></div>' +
						'<div class="about-biocv-turn__flip-face about-biocv-turn__flip-face--back" aria-hidden="true"></div>' +
					'</div>' +
				'</div>';
			const under = overlay.querySelector('.about-biocv-under');
			const front = overlay.querySelector('.about-biocv-turn__flip-face--front');
			if (under) under.appendChild(cloneAboutPage(toCv ? 'cv' : 'bio'));
			if (front) front.appendChild(cloneAboutPage(toCv ? 'bio' : 'cv'));
			document.body.appendChild(overlay);
			return overlay;
		}

		function cleanup(overlay, flipEl) {
			animating = false;
			try { document.body.classList.remove('about-biocv-dragging'); } catch {}
			try {
				if (flipEl) {
					flipEl._mskPhoneMenuPaper = false;
					flipEl.style.transition = '';
					flipEl.style.animation = '';
					flipEl.style.transform = '';
					flipEl.style.clipPath = '';
					const curl = flipEl._mskLiveCurl;
					if (curl && curl.front) {
						curl.front.style.clipPath = '';
						curl.front.style.opacity = '';
					}
					if (curl && curl.flap) {
						try { curl.flap.remove(); } catch (_) { curl.flap.style.display = 'none'; }
					}
					if (curl && curl.shade) {
						try { curl.shade.remove(); } catch (_) {}
					}
					flipEl._mskLiveCurl = null;
					flipEl._mskPaperCornerY = null;
					flipEl._mskHoldFx = null;
				}
			} catch {}
			try {
				document.querySelectorAll('.about-biocv-transition').forEach((n) => {
					try { n.remove(); } catch (_) {}
				});
			} catch {}
			try { if (overlay && overlay.parentNode) overlay.remove(); } catch {}
		}

		function runMenuPeel(toCv) {
			if (!onPhone() || animating) return;
			if (toCv && isCv()) return;
			if (!toCv && !isCv()) return;
			animating = true;
			const sign = toCv ? -1 : 1;
			try { document.body.style.overflow = 'hidden'; } catch {}
			const overlay = ensureOverlay(toCv);
			overlay.classList.add('is-ready', 'is-turning', 'msk-phone-menu-paper-flip');
			try { document.body.classList.add('about-biocv-dragging'); } catch {}
			const flipEl = overlay.querySelector('.about-biocv-turn__flip');
			if (flipEl) {
				flipEl._mskPaperCornerY = null;
				flipEl._mskHoldFx = null;
				flipEl._mskPaperSideBand = false;
			}
			mskAnimatePhoneMenuPaperFlip(flipEl, sign, 820, () => {
				setCv(toCv);
				cleanup(overlay, flipEl);
				try { document.body.style.overflow = 'hidden'; } catch {}
			});
		}

		function syncFromHash() {
			if (!onPhone() || animating) return;
			try {
				const hash = (location.hash || '').toLowerCase();
				if (hash === '#cv' || hash === '#udmaerkelser') setCv(true);
				else setCv(false);
			} catch {}
		}

		function boot() {
			if (!onPhone()) return;
			document.documentElement.classList.add('msk-about-phone-biocv');
			try { document.body.style.overflow = 'hidden'; } catch {}
			try { mskSizePaperHandles(); } catch {}
			syncFromHash();
			if (!window._mskBioCvHashBound) {
				window._mskBioCvHashBound = true;
				window.addEventListener('hashchange', syncFromHash);
			}
			if (!window._mskBioCvMenuBound) {
				window._mskBioCvMenuBound = true;
				document.addEventListener('click', (e) => {
					if (!onPhone() || animating) return;
					const a = e.target && e.target.closest ? e.target.closest('a') : null;
					if (!a) return;
					if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
					const hrefAttr = (a.getAttribute('href') || '').trim();
					const hrefLower = hrefAttr.toLowerCase();
					const toCv =
						hrefLower === 'about.html#cv' ||
						hrefLower === 'about.html#udmaerkelser' ||
						hrefLower === '#cv' ||
						hrefLower === '#udmaerkelser';
					const toBio =
						hrefLower === 'about.html' ||
						hrefLower === './about.html' ||
						hrefLower === 'about.html#' ||
						hrefLower === 'about.html#top';
					if (toCv && !isCv()) {
						try { e.preventDefault(); } catch {}
						try { e.stopImmediatePropagation(); } catch {}
						try { closeMobileBurgerMenu(true); } catch {}
						runMenuPeel(true);
						return;
					}
					if (toBio && isCv()) {
						try { e.preventDefault(); } catch {}
						try { e.stopImmediatePropagation(); } catch {}
						try { closeMobileBurgerMenu(true); } catch {}
						runMenuPeel(false);
					}
				}, true);
			}
		}
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
		else boot();
	})();

	// Kontakt -> Om mig: flip the LEFT page to the RIGHT side (reverse direction).
	(function initContactToAboutFlip() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/contact.html') && !path.endsWith('contact.html')) return;
		} catch {
			return;
		}

		const FLIP_MS = getPageFlipMs(4200);
		const NAV_MS = 140;

		function ensureOverlay() {
			let overlay = document.querySelector('.contact-about-transition');
			/* Telefon løbende rækkefølge: Kontakt ← CV — about-preview er CV-siden */
			let aboutSrc = `about.html?preview=1&v=${window.mskAssetV || ''}`;
			try {
				if (window.matchMedia && (
					window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches ||
					window.matchMedia('(max-width: 640px) and (max-aspect-ratio: 1/1)').matches
				) || document.documentElement.classList.contains('phone-portrait-zoom-stable')) {
					aboutSrc = `about.html?preview=1&phonePage=cv&v=${window.mskAssetV || ''}`;
				}
			} catch (_) {}
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'contact-about-transition';
				overlay.innerHTML = `
					<div class="contact-about-turn" aria-hidden="true">
						<div class="contact-about-turn__under contact-about-turn__under--left">
							<iframe class="contact-about-turn__frame contact-about-turn__frame--left contact-about-turn__under-frame contact-about-turn__under-frame--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="contact-about-turn__frame contact-about-turn__frame--left contact-about-turn__under-frame contact-about-turn__under-frame--about" src="${aboutSrc}" title="Om mig (left under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="contact-about-turn__under contact-about-turn__under--right">
							<iframe class="contact-about-turn__frame contact-about-turn__frame--right contact-about-turn__under-frame contact-about-turn__under-frame--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="contact-about-turn__frame contact-about-turn__frame--right contact-about-turn__under-frame contact-about-turn__under-frame--about" src="${aboutSrc}" title="Om mig (right under)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<div class="contact-about-turn__flip">
							<div class="contact-about-turn__flip-face contact-about-turn__flip-face--front">
								<!-- Swap DESIGN on the FLIPPING page at mid (50%) -->
								<iframe class="contact-about-turn__frame contact-about-turn__frame--left contact-about-turn__flip-front contact-about-turn__flip-front--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left turning page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
								<iframe class="contact-about-turn__frame contact-about-turn__frame--right contact-about-turn__flip-front contact-about-turn__flip-front--about" src="${aboutSrc}" title="Om mig (right turning page after mid)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="contact-about-turn__flip-face contact-about-turn__flip-face--back">
								<iframe class="contact-about-turn__frame contact-about-turn__frame--right contact-about-turn__flip-back" src="${aboutSrc}" title="Om mig (right on backface)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
			return overlay;
		}

		function startFlipToAbout(targetHref) {
			const body = document.body;
			if (body.classList.contains('contact-about-flipping')) return;
			const existing = document.querySelector('.contact-about-transition');
			if (existing && !existing.classList.contains('is-preloading')) return;

			try {
				const old = document.querySelector('.contact-about-transition');
				// If we're preloading, reuse the overlay instead of removing it.
				if (old && !old.classList.contains('is-preloading')) old.remove();
			} catch {}

			const overlay = ensureOverlay();
			overlay.classList.remove('swap-under-left', 'swap-under-right', 'swap-flip-mid', 'msk-phone-menu-paper-flip');
			try { overlay.classList.remove('is-preloading'); } catch {}
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			body.classList.add('contact-about-flip-active');
			body.classList.add('contact-about-flipping');
			body.style.overflow = 'hidden';

			const flipEl = overlay && overlay.querySelector ? overlay.querySelector('.contact-about-turn__flip') : null;
			try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}

			/* Telefon MENU Kontakt→CV: papir-peel (ikke gammel CSS rotateY). */
			if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) {
				let aboutHref = targetHref;
				try {
					const u = String(targetHref || '');
					if (u.indexOf('#') === -1) aboutHref = (u.split('?')[0] || 'about.html') + '#cv';
				} catch (_) {
					aboutHref = 'about.html#cv';
				}
				try {
					overlay.classList.add('is-ready', 'is-turning', 'swap-under-left', 'msk-phone-menu-paper-flip');
				} catch {}
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				mskAnimatePhoneMenuPaperFlip(flipEl, 1, Math.min(FLIP_MS, 900), () => {
					try { window.location.href = aboutHref; } catch {}
				});
				return;
			}

			// Make overlay visible BEFORE hiding the current page (prevents a 1-frame blank flash).
			try { overlay.classList.add('is-ready'); } catch {}

			// Delay the turning-sheet design swap slightly AFTER the visual midpoint,
			// so it changes when the page moves past the center into the right side.
			const FLIP_SHEET_SWAP_T = 0.60;

			let midSwapScheduled = false;
			let underSwapScheduled = false;
			function scheduleMidSwapFromNow() {
				if (midSwapScheduled) return;
				midSwapScheduled = true;
				window.setTimeout(() => {
					try { overlay.classList.add('swap-flip-mid'); } catch {}
				}, Math.round(FLIP_MS * FLIP_SHEET_SWAP_T));
			}
			function scheduleUnderSwapsFromNow() {
				if (underSwapScheduled) return;
				underSwapScheduled = true;
				// Left under-page can change early (it becomes visible quickly).
				window.setTimeout(() => {
					try { overlay.classList.add('swap-under-left'); } catch {}
				}, 60);
				// Right under-page (CV/right page) must change very late.
				window.setTimeout(() => {
					try { overlay.classList.add('swap-under-right'); } catch {}
				}, Math.round(FLIP_MS * 0.985));
			}

			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					overlay.classList.add('is-ready');
					requestAnimationFrame(() => {
						overlay.classList.add('is-turning');
						// Start the 50% timer when the animation actually starts painting.
						try {
							if (flipEl && flipEl.addEventListener) {
								flipEl.addEventListener('animationstart', () => {
									scheduleMidSwapFromNow();
									scheduleUnderSwapsFromNow();
								}, { once: true });
							}
						} catch {}
						// Fallback: if animationstart doesn't fire, schedule shortly after turning begins.
						window.setTimeout(() => {
							if (!midSwapScheduled) scheduleMidSwapFromNow();
							if (!underSwapScheduled) scheduleUnderSwapsFromNow();
						}, 120);
					});
				});
			});

			navigateAfterFlip({ element: flipEl, fallbackMs: FLIP_MS + NAV_MS, href: targetHref });
		}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			const hrefLower = hrefAttr.toLowerCase();
			if (!(hrefLower === 'about.html' || hrefLower.startsWith('about.html#') || hrefLower.startsWith('about.html?'))) return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			startFlipToAbout(a.href);
		}, true);

		// Preload the overlay (and its iframes) to avoid a brief "no design" flash.
		(function preloadOnce() {
			try {
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (document.documentElement.classList.contains('transition-preview')) return;
				const ov = ensureOverlay();
				ov.classList.add('is-preloading');
			} catch {}
		})();

		// Drag-to-turn (Kontakt -> Om mig) from bottom-left corner.
		(function initContactToAboutDrag() {
			const DRAG_CLASS = 'contact-about-dragging';
			const COMPLETE_THRESHOLD = 0.5; // only commit after passing the middle
			const DRAG_PX = Math.max(260, Math.min(520, Math.round((mskViewportSize().w || window.innerWidth) * 0.38)));

			let handle = null;
			let dragging = false;
			let startX = 0;
			let progress = 0;
			let rafId = 0;

			function clamp01(x) { return Math.max(0, Math.min(1, x)); }
			function ensureHandle() {
				if (handle && document.body.contains(handle)) return handle;
				handle = document.createElement('div');
				handle.className = 'page-turn-handle page-turn-handle--left';
				handle.setAttribute('aria-hidden', 'true');
				document.body.appendChild(handle);
				try { mskSizePaperHandles(); } catch {}
				return handle;
			}

			function setProgress(p, x, seamX, flipEl, overlay) {
				progress = clamp01(p);
				const angle = 180 * progress;
				try {
					if (flipEl && !mskPaintPaperDrag(flipEl, progress, 1)) {
						flipEl.style.animation = 'none';
						flipEl.style.transition = 'none';
						flipEl.style.transform = `rotateY(${angle}deg)`;
					}
				} catch {}

				try {
					if (overlay) {
						// The page being revealed changes from the first pull.
						if (progress > 0) overlay.classList.add('swap-under-left');
						else overlay.classList.remove('swap-under-left');

						const cursorPastMiddle = (typeof x === 'number' && typeof seamX === 'number') ? (x >= seamX) : (progress >= 0.5);
						if (progress >= 0.5 && cursorPastMiddle) overlay.classList.add('swap-flip-mid');
						else overlay.classList.remove('swap-flip-mid');

						// The side the sheet lands on stays until the sheet covers it.
						if (progress >= 0.92) overlay.classList.add('swap-under-right');
						else overlay.classList.remove('swap-under-right');
					}
				} catch {}
			}

			function cleanup(overlay, flipEl) {
				dragging = false;
				if (rafId) cancelAnimationFrame(rafId);
				rafId = 0;
				try {
					const c = document.querySelector('.msk-contact-about-drag-catcher');
					if (c) c.remove();
				} catch (_) {}
				try { document.body.classList.remove(DRAG_CLASS, 'contact-about-flip-active', 'contact-about-flipping'); } catch {}
				try { document.body.style.overflow = ''; } catch {}
				mskParkPageTurnOverlay(overlay, flipEl);
				try {
					if (flipEl) {
						flipEl.style.transition = '';
						flipEl.style.animation = '';
						flipEl.style.transform = '';
					}
				} catch {}
			}

			function startDrag(e) {
				if (dragging) return;
				if (typeof mskIsPhoneMenuNavOnly === 'function' && mskIsPhoneMenuNavOnly()) return;
				if (typeof mskPointerHitsNavChrome === 'function' && mskPointerHitsNavChrome(e)) return;
				if (!e || e.button !== 0) return;
				if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
				e.preventDefault();

				dragging = true;
				startX = e.clientX;

				const body = document.body;
				body.classList.add('contact-about-flip-active', 'contact-about-flipping', DRAG_CLASS);
				body.style.overflow = 'hidden';

				try {
					const old = document.querySelector('.contact-about-transition');
					if (old) old.remove();
				} catch {}

				const overlay = ensureOverlay();
				overlay.classList.add('is-ready', 'is-turning');
				try { mskApplyAboutContactPortraitFullPage(overlay); } catch (_) {}
				const flipEl = overlay.querySelector('.contact-about-turn__flip');
				if (flipEl) {
					flipEl._mskPaperCornerY = null;
					flipEl._mskHoldFx = null;
					flipEl._mskPaperSideBand = false;
					flipEl._mskPaperTouch = null;
					try {
						if (typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage()) {
							flipEl._mskPaperEdgeDrag = false;
						}
					} catch (_) {}
				}
				try { mskPaperNotePointer(flipEl, e); } catch {}

				const catcher = document.createElement('div');
				catcher.className = 'msk-contact-about-drag-catcher';
				catcher.setAttribute('aria-hidden', 'true');
				catcher.style.cssText = 'position:fixed;inset:0;z-index:100000;background:transparent;pointer-events:auto;touch-action:none;';
				try { document.body.appendChild(catcher); } catch (_) {}
				try { catcher.setPointerCapture && catcher.setPointerCapture(e.pointerId); } catch (_) {}

				function onMove(ev) {
					if (!dragging) return;
					const x = (ev && typeof ev.clientX === 'number') ? ev.clientX : startX;
					const vw = mskViewportSize().w || window.innerWidth || 1;
					const seamX = vw * 0.5;
					let onePage = false;
					try {
						onePage = !!(typeof mskIsTabletPortraitSinglePage === 'function' && mskIsTabletPortraitSinglePage());
					} catch (_) {}

					let p = 0;
					if (onePage) {
						/* One-page (phone LS): fuld bredde + ease = langsom venstre-peel-feel. */
						const rightEdge = Math.min(vw - 8, vw * 0.96);
						if (x <= startX) p = 0;
						else p = Math.min(1, (x - startX) / Math.max(1, rightEdge - startX));
						p = mskPhoneLsPeelEase(p);
					} else if (x <= startX) {
						p = 0;
					} else if (x <= seamX) {
						const denom = Math.max(1, (seamX - startX));
						p = ((x - startX) / denom) * 0.5;
					} else {
						p = 0.5 + ((x - seamX) / Math.max(1, (vw - seamX))) * 0.5;
					}
					if (mskIsTabletPaperDrag()) {
						mskPaperNotePointer(flipEl, ev);
						setProgress(p, x, seamX, flipEl, overlay);
					} else if (!rafId) {
						rafId = requestAnimationFrame(() => {
							rafId = 0;
							setProgress(p, x, seamX, flipEl, overlay);
						});
					}
				}

				function onUp(ev) {
					try {
						if (ev) {
							ev.preventDefault();
							ev.stopPropagation();
						}
					} catch {}
					try {
						if (catcher && catcher.parentNode) catcher.remove();
					} catch (_) {}
					window.removeEventListener('pointermove', onMove, true);
					window.removeEventListener('pointerup', onUp, true);
					window.removeEventListener('pointercancel', onUp, true);

					const paperRel = mskPaperDragRelease(flipEl, 1, progress, (info) => {
						if (info && !info.complete) cleanup(overlay, flipEl);
					});
					const shouldComplete = paperRel ? paperRel.complete : (progress >= COMPLETE_THRESHOLD);
					if (!shouldComplete) {
						try {
							if (flipEl && !paperRel) {
								flipEl.style.transition = 'transform 260ms cubic-bezier(.2,.9,.2,1)';
								flipEl.style.transform = 'rotateY(0deg)';
							}
						} catch {}
						if (!paperRel) window.setTimeout(() => cleanup(overlay, flipEl), 280);
						return;
					}

					mskArmPageTurnGhostClickGuard(520);

					let finishMs = 520;
					try {
						if (flipEl && !paperRel) {
							const ease = getPageFlipEase('cubic-bezier(.42,0,.58,1)');
							const remaining = Math.max(0, 1 - progress);
							finishMs = Math.round(Math.max(420, Math.min(FLIP_MS, FLIP_MS * remaining)));
							flipEl.style.transition = `transform ${finishMs}ms ${ease}`;
							flipEl.style.transform = `rotateY(180deg)`;
						}
						overlay.classList.add('swap-flip-mid');
						overlay.classList.add('swap-under-left');
						window.setTimeout(() => {
							try { overlay.classList.add('swap-under-right'); } catch {}
						}, Math.round(Math.max(0, finishMs - 40)));
					} catch {}
					/* Telefon: Kontakt ← CV ← bio ← Projekter — land på CV-siden */
					let aboutHref = 'about.html';
					try {
						if (window.matchMedia && (
							window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches ||
							window.matchMedia('(max-width: 640px) and (max-aspect-ratio: 1/1)').matches
						) || document.documentElement.classList.contains('phone-portrait-zoom-stable')) {
							aboutHref = 'about.html#cv';
						}
					} catch (_) {}
					window.setTimeout(() => { window.location.href = aboutHref; }, Math.round(Math.max(520, Math.min(FLIP_MS + 140, (FLIP_MS * (1 - progress)) + 260))));
				}

				window.addEventListener('pointermove', onMove, true);
				window.addEventListener('pointerup', onUp, true);
				window.addEventListener('pointercancel', onUp, true);
			}

			const h = ensureHandle();
			try {
				h.addEventListener('pointerdown', (e) => {
					try { h.setPointerCapture && h.setPointerCapture(e.pointerId); } catch {}
					startDrag(e);
				});
			} catch {}
		})();
	})();

	// Matrix-ish text morph (scramble -> resolve).
	function matrixMorphText(el, finalText, opts = {}) {
		if (!el) return;
		const {
			// one-character-at-a-time pacing
			stepMs = 55,
			stepMinMs,
			stepMaxMs,
			easeInOut = false,
			flickerSteps = 4,
			flickerMs = 20,
			charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
			startDelayMs = 0,
			keepSpaces = true,
			lockedClass = 'matrix-char',
			orderMode = 'ltr', // 'ltr' | 'random' | 'center-out'
			dropClass = 'matrix-drop',
			// If omitted, we start from whatever the element currently shows (handwritten text, or "0000" noise, etc.)
			initialText,
			onComplete
		} = opts;

		const target = String(finalText ?? '');
		const len = target.length;
		const randChar = () => charset[Math.floor(Math.random() * charset.length)] || '0';
		const isSpace = (ch) => (keepSpaces && ch === ' ');

		function stepDelayMsAt(t01) {
			if (!easeInOut) return Math.max(0, stepMs);
			const mid = Math.max(0, stepMs);
			const min = Math.max(0, stepMinMs ?? Math.round(mid * 0.70));
			const max = Math.max(min, stepMaxMs ?? Math.round(mid * 1.70));
			// Ease-in-out by timing (slow at ends, fast in middle).
			const c = Math.cos(Math.PI * Math.min(1, Math.max(0, t01)));
			const endBoost = c * c; // 1 at ends, 0 at middle
			return Math.round(min + (max - min) * endBoost);
		}

		function shuffleInPlace(arr) {
			for (let i = arr.length - 1; i > 0; i--) {
				const j = Math.floor(Math.random() * (i + 1));
				[arr[i], arr[j]] = [arr[j], arr[i]];
			}
			return arr;
		}

		const start = () => {
			// Start from existing text (handwritten), then convert one letter at a time to Matrix font.
			const startText = String(initialText ?? el.textContent ?? target);
			const base = (startText + target).slice(0, len); // ensure length >= target

			// Build per-letter spans so font can change per character.
			el.textContent = '';
			const spans = new Array(len);
			for (let i = 0; i < len; i++) {
				const ch = base[i] ?? target[i] ?? '';
				const sp = document.createElement('span');
				if (keepSpaces && ch === ' ') {
					sp.classList.add('matrix-space');
					sp.textContent = '\u00A0';
				} else {
					sp.textContent = ch;
				}
				spans[i] = sp;
				el.appendChild(sp);
			}

			// Decide order of letters to transform (skip spaces).
			const order = [];
			for (let i = 0; i < len; i++) if (!isSpace(target[i])) order.push(i);
			if (orderMode === 'random') {
				shuffleInPlace(order);
			} else if (orderMode === 'center-out') {
				order.sort((a, b) => {
					const ca = Math.abs(a - (len - 1) / 2);
					const cb = Math.abs(b - (len - 1) / 2);
					return ca - cb;
				});
			}

			let orderPos = 0;
			const denom = Math.max(1, order.length - 1);
			const nextDelay = () => stepDelayMsAt(orderPos / denom);
			function nextChar() {
				if (orderPos >= order.length) {
					// Ensure exact final text.
					for (let i = 0; i < len; i++) {
						if (keepSpaces && target[i] === ' ') {
							spans[i].classList.add('matrix-space');
							spans[i].textContent = '\u00A0';
						} else {
							spans[i].textContent = target[i];
						}
					}
					try { if (typeof onComplete === 'function') onComplete(); } catch {}
					return;
				}
				const idx = order[orderPos];

				let f = 0;
				function flicker() {
					// Switch THIS letter into matrix font while it scrambles.
					try {
						spans[idx].classList.add(lockedClass);
						if (dropClass) spans[idx].classList.add(dropClass);
					} catch {}
					if (f < flickerSteps) {
						spans[idx].textContent = randChar();
						f += 1;
						window.setTimeout(flicker, Math.max(0, flickerMs));
						return;
					}
					// lock final char
					spans[idx].textContent = target[idx];
					try { if (dropClass) spans[idx].classList.remove(dropClass); } catch {}
					orderPos += 1;
					window.setTimeout(nextChar, nextDelay());
				}
				flicker();
			}

			nextChar();
		};

		if (startDelayMs > 0) window.setTimeout(start, startDelayMs);
		else start();
	}

	function renderMatrixHeadline(el, text) {
		if (!el) return;
		const s = String(text ?? '');
		el.textContent = '';
		for (let i = 0; i < s.length; i++) {
			const ch = s[i];
			if (ch === ' ') {
				const sp = document.createElement('span');
				sp.className = 'matrix-space';
				sp.textContent = '\u00A0';
				el.appendChild(sp);
				continue;
			}
			const sp = document.createElement('span');
			sp.className = 'matrix-char';
			sp.textContent = ch;
			el.appendChild(sp);
		}
	}

	function getMatrixTextBounds(el) {
		try {
			const chars = el ? Array.from(el.querySelectorAll('.matrix-char, .matrix-space')) : [];
			if (!chars.length) return el ? el.getBoundingClientRect() : null;
			let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
			let seen = false;
			for (const ch of chars) {
				const r = ch.getBoundingClientRect();
				if (!r || !(r.width > 0 || r.height > 0)) continue;
				seen = true;
				minX = Math.min(minX, r.x);
				minY = Math.min(minY, r.y);
				maxX = Math.max(maxX, r.x + r.width);
				maxY = Math.max(maxY, r.y + r.height);
			}
			if (!seen) return el ? el.getBoundingClientRect() : null;
			// Snap to pixel grid to avoid subpixel mismatch between layers.
			const x = Math.round(minX);
			const y = Math.round(minY);
			const w = Math.round(maxX - minX);
			const h = Math.round(maxY - minY);
			return { x, y, w, h };
		} catch {
			return el ? el.getBoundingClientRect() : null;
		}
	}

	// "Mit AI Univers": close the book and slide to center.
	(function initAiUniverseCloseTransition() {
		function isDesktopAiClose() {
			try {
				return !!(window.matchMedia && window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches);
			} catch {
				return false;
			}
		}

		/* Tablet fra forsiden: samme bogvending som computer. Telefon beholder den korte lukning. */
		function isTabletAiHome() {
			try {
				if (!window.matchMedia) return false;
				const phone =
					window.matchMedia('(max-width: 640px)').matches ||
					document.documentElement.classList.contains('phone-portrait-zoom-stable') ||
					window.matchMedia('(max-height: 520px) and (orientation: landscape) and (pointer: coarse)').matches;
				if (phone) return false;
				return (
					window.matchMedia('(min-width: 641px) and (pointer: coarse) and (min-height: 521px)').matches ||
					window.matchMedia('(min-width: 641px) and (min-height: 521px) and (hover: none)').matches
				);
			} catch {
				return false;
			}
		}

		function getAiCloseFollowPages(source) {
			if (!source) return [];
			if (source.kind === 'projects') return ['about.html', 'contact.html'];
			if (source.kind === 'about') return ['contact.html'];
			return [];
		}

		function aiClosePreviewSrc(href) {
			let src = String(href || '').split('#')[0];
			if (!src) return '';
			if (!/[?&]preview=1(?:&|$)/.test(src)) {
				src += (src.indexOf('?') >= 0 ? '&' : '?') + 'preview=1';
			}
			return src;
		}

		function getAiCloseSource() {
			const path = String((window.location.pathname || '').split('/').pop() || '').toLowerCase();
			const hash = String(window.location.hash || '').toLowerCase();
			const body = document.body;
			if (
				(body && body.classList.contains('home-notebook-page')) ||
				path === '' ||
				path === 'index.html'
			) {
				return { kind: 'home', mode: 'book', pages: 0 };
			}
			if (
				(body && body.classList.contains('contact-sketchbook-page')) ||
				path === 'contact.html'
			) {
				return { kind: 'contact', mode: 'pages', pages: 1 };
			}
			if (
				(body && body.classList.contains('about-sketchbook-page')) ||
				path === 'about.html' ||
				hash === '#cv' ||
				hash === '#udmaerkelser'
			) {
				return { kind: 'about', mode: 'pages', pages: 2 };
			}
			return { kind: 'projects', mode: 'pages', pages: 3 };
		}

		function clearAiCloseLeaves(overlay) {
			try {
				overlay.querySelectorAll('.ai-close-leaf').forEach((el) => el.remove());
			} catch {}
		}

		function clearAiPcd(overlay) {
			try {
				overlay.querySelectorAll('.ai-pcd-turn').forEach((el) => el.remove());
			} catch {}
		}

		function aiPcdFrame(extraClass, href, title) {
			const isRight = /\bai-pcd-frame--right\b/.test(String(extraClass || ''));
			const left = isRight ? '-50vw' : '0';
			return `<iframe class="ai-pcd-frame ${extraClass}" src="${aiClosePreviewSrc(href)}" title="${title}" loading="eager" referrerpolicy="no-referrer" tabindex="-1" style="position:absolute;top:0;left:${left};width:100vw;min-width:100vw;height:100%;border:0;background:transparent;pointer-events:none;"></iframe>`;
		}

		function aiPcdLeatherFlipHtml() {
			return `
				<div class="ai-pcd-flip ai-pcd-flip--leather">
					<div class="ai-pcd-face ai-pcd-face--front">
						${aiPcdFrame('ai-pcd-frame--right', 'contact.html', 'Kontakt (right last page)')}
					</div>
					<div class="ai-pcd-face ai-pcd-face--back ai-pcd-face--leather">
						<div class="ai-back-title" aria-hidden="true">MIT AI UNIVERS</div>
					</div>
				</div>
			`;
		}

		function resetAiPcdLayer(layer, source) {
			if (!layer) return;
			layer.className = 'ai-pcd-turn';
			layer.classList.add(
				source && source.kind === 'about'
					? 'ai-pcd--from-about'
					: (source && source.kind === 'contact' ? 'ai-pcd--from-contact' : 'ai-pcd--from-projects')
			);
			layer.setAttribute('aria-hidden', 'true');
		}

		function ensureAiPcdLayer(overlay, source) {
			if (!overlay || !source) return null;
			const existing = overlay.querySelector('.ai-pcd-turn');
			if (existing && existing.dataset.kind === source.kind && existing.dataset.v === 'first-flip-right') {
				resetAiPcdLayer(existing, source);
				return existing;
			}
			clearAiPcd(overlay);
			const layer = document.createElement('div');
			layer.dataset.kind = source.kind;
			layer.dataset.v = 'first-flip-right';
			resetAiPcdLayer(layer, source);
			if (source.kind === 'projects') {
				layer.innerHTML = `
					<div class="ai-pcd-under ai-pcd-under--left">
						${aiPcdFrame('ai-pcd-frame--left ai-pcd-under-frame ai-pcd-under-left--projects', 'projects.html', 'Projekter (left under)')}
						${aiPcdFrame('ai-pcd-frame--left ai-pcd-under-frame ai-pcd-under-left--about', 'about.html', 'Om mig (left under)')}
						${aiPcdFrame('ai-pcd-frame--left ai-pcd-under-frame ai-pcd-under-left--contact', 'contact.html', 'Kontakt (left under)')}
					</div>
					<div class="ai-pcd-under ai-pcd-under--right">
						${aiPcdFrame('ai-pcd-frame--right ai-pcd-under-frame ai-pcd-under-right--projects', 'projects.html', 'Projekter (right under)')}
						${aiPcdFrame('ai-pcd-frame--right ai-pcd-under-frame ai-pcd-under-right--about', 'about.html', 'Om mig (right under)')}
						${aiPcdFrame('ai-pcd-frame--right ai-pcd-under-frame ai-pcd-under-right--contact', 'contact.html', 'Kontakt (right under)')}
					</div>
					<div class="ai-pcd-flip ai-pcd-flip--1">
						<div class="ai-pcd-face ai-pcd-face--front">
							${aiPcdFrame('ai-pcd-frame--right ai-pcd-flip1-front--projects', 'projects.html', 'Projekter (right turning page)')}
							${aiPcdFrame('ai-pcd-frame--left ai-pcd-flip1-front--about', 'about.html', 'Om mig (left turning page after mid)')}
						</div>
						<div class="ai-pcd-face ai-pcd-face--back">
							${aiPcdFrame('ai-pcd-frame--left', 'about.html', 'Om mig (left on backface)')}
						</div>
					</div>
					<div class="ai-pcd-flip ai-pcd-flip--2">
						<div class="ai-pcd-face ai-pcd-face--front">
							${aiPcdFrame('ai-pcd-frame--right ai-pcd-flip2-front--about', 'about.html', 'Om mig (right turning page)')}
							${aiPcdFrame('ai-pcd-frame--left ai-pcd-flip2-front--contact', 'contact.html', 'Kontakt (left turning page after mid)')}
						</div>
						<div class="ai-pcd-face ai-pcd-face--back">
							${aiPcdFrame('ai-pcd-frame--left', 'contact.html', 'Kontakt (left on backface)')}
						</div>
					</div>
					${aiPcdLeatherFlipHtml()}
				`;
			} else if (source.kind === 'about') {
				layer.innerHTML = `
					<div class="ai-pcd-under ai-pcd-under--left">
						${aiPcdFrame('ai-pcd-frame--left ai-pcd-under-frame ai-pcd-under-left--about', 'about.html', 'Om mig (left under)')}
						${aiPcdFrame('ai-pcd-frame--left ai-pcd-under-frame ai-pcd-under-left--contact', 'contact.html', 'Kontakt (left under)')}
					</div>
					<div class="ai-pcd-under ai-pcd-under--right">
						${aiPcdFrame('ai-pcd-frame--right ai-pcd-under-frame ai-pcd-under-right--about', 'about.html', 'Om mig (right under)')}
						${aiPcdFrame('ai-pcd-frame--right ai-pcd-under-frame ai-pcd-under-right--contact', 'contact.html', 'Kontakt (right under)')}
					</div>
					<div class="ai-pcd-flip ai-pcd-flip--1">
						<div class="ai-pcd-face ai-pcd-face--front">
							${aiPcdFrame('ai-pcd-frame--right ai-pcd-flip2-front--about', 'about.html', 'Om mig (right turning page)')}
							${aiPcdFrame('ai-pcd-frame--left ai-pcd-flip2-front--contact', 'contact.html', 'Kontakt (left turning page after mid)')}
						</div>
						<div class="ai-pcd-face ai-pcd-face--back">
							${aiPcdFrame('ai-pcd-frame--left', 'contact.html', 'Kontakt (left on backface)')}
						</div>
					</div>
					${aiPcdLeatherFlipHtml()}
				`;
			} else if (source.kind === 'contact') {
				layer.innerHTML = `
					<div class="ai-pcd-under ai-pcd-under--left">
						${aiPcdFrame('ai-pcd-frame--left ai-pcd-under-frame ai-pcd-under-left--contact', 'contact.html', 'Kontakt (left under)')}
					</div>
					<div class="ai-pcd-under ai-pcd-under--right">
						${aiPcdFrame('ai-pcd-frame--right ai-pcd-under-frame ai-pcd-under-right--contact', 'contact.html', 'Kontakt (right under)')}
					</div>
					${aiPcdLeatherFlipHtml()}
				`;
			} else {
				return null;
			}
			overlay.appendChild(layer);
			return layer;
		}

		function watchAiPcdSeam(layer, flipEl, midClass, flipMs) {
			if (!layer || !flipEl) return;
			let scheduled = false;
			function scheduleFromAnimationStart() {
				if (scheduled) return;
				scheduled = true;
				let done = false;
				const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
				const fallbackMs = Math.round(flipMs * 0.5) + 40;
				function tick() {
					if (done) return;
					try {
						const ang = angleDegFromMatrix3d(window.getComputedStyle(flipEl).transform);
						if (typeof ang === 'number' && ang <= -90) {
							layer.classList.add(midClass);
							done = true;
							return;
						}
					} catch {}
					const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
					if ((now - startAt) >= fallbackMs) {
						layer.classList.add(midClass);
						done = true;
						return;
					}
					requestAnimationFrame(tick);
				}
				requestAnimationFrame(tick);
			}
			try {
				flipEl.addEventListener('animationstart', scheduleFromAnimationStart, { once: true });
			} catch {}
			window.setTimeout(() => { if (!scheduled) scheduleFromAnimationStart(); }, 140);
		}

		function playAiPcdThen(overlay, source, flipMs, settleMs, done) {
			const layer = overlay && overlay.querySelector('.ai-pcd-turn');
			if (!layer) {
				try { done && done(); } catch {}
				return;
			}
			try {
				layer.style.setProperty('--pageFlipMs', `${flipMs}ms`);
			} catch {}
			let finished = false;
			const finish = () => {
				if (finished) return;
				finished = true;
				window.setTimeout(() => {
					try { done && done(); } catch {}
				}, settleMs);
			};
			const contentFlips = Array.from(layer.querySelectorAll('.ai-pcd-flip--1, .ai-pcd-flip--2'));
			const leatherFlip = layer.querySelector('.ai-pcd-flip--leather');
			if (!contentFlips.length && !leatherFlip) {
				finish();
				return;
			}

			const clearStage = () => {
				layer.classList.remove(
					'stage-1', 'stage-2', 'stage-leather',
					'is-turning-1', 'is-turning-2', 'is-turning-leather',
					'swap1-mid', 'swap2-mid', 'swap-leather-mid',
					'swap1-under-right', 'swap2-under-right', 'swap-leather-right'
				);
			};

			const playOne = (flipEl, stageClass, turningClass, underClass, midClass, next) => {
				clearStage();
				layer.classList.add(stageClass, turningClass, underClass);
				watchAiPcdSeam(layer, flipEl, midClass, flipMs);
				let nextDone = false;
				const go = () => {
					if (nextDone) return;
					nextDone = true;
					try { flipEl.removeEventListener('animationend', onEnd); } catch {}
					next();
				};
				const onEnd = (e) => {
					if (!e || e.target !== flipEl) return;
					if (e.animationName && e.animationName !== 'pageRightToLeft') return;
					go();
				};
				try { flipEl.addEventListener('animationend', onEnd); } catch {}
				window.setTimeout(go, flipMs + 200);
			};

			const run = (i) => {
				if (i < contentFlips.length) {
					const n = i + 1;
					playOne(
						contentFlips[i],
						`stage-${n}`,
						`is-turning-${n}`,
						`swap${n}-under-right`,
						`swap${n}-mid`,
						() => run(i + 1)
					);
					return;
				}
				if (leatherFlip) {
					playOne(
						leatherFlip,
						'stage-leather',
						'is-turning-leather',
						'swap-leather-right',
						'swap-leather-mid',
						finish
					);
					return;
				}
				finish();
			};
			run(0);
		}

		function playLeatherOnPcd(pcdOverlay, flipMs, settleMs, done) {
			if (!pcdOverlay) {
				try { done && done(); } catch {}
				return;
			}
			const host = pcdOverlay.querySelector('.pcd-turn') || pcdOverlay;
			let leather = pcdOverlay.querySelector('.pcd-flip--leather');
			if (!leather) {
				leather = document.createElement('div');
				leather.className = 'pcd-flip pcd-flip--leather';
				leather.innerHTML = `
					<div class="pcd-flip-face pcd-flip-face--front">
						<iframe class="pcd-frame pcd-frame--right" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (right last page)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
					</div>
					<div class="pcd-flip-face pcd-flip-face--back ai-pcd-face--leather">
						<div class="ai-back-title" aria-hidden="true">MIT AI UNIVERS</div>
					</div>
				`;
				host.appendChild(leather);
			}
			try {
				pcdOverlay.classList.remove(
					'stage-1', 'stage-2', 'is-turning-1', 'is-turning-2',
					'swap1-mid', 'swap2-mid', 'swap1-under-right', 'swap2-under-right'
				);
				pcdOverlay.classList.add('stage-leather', 'is-turning-leather', 'swap-leather-right');
			} catch {}
			watchAiPcdSeam(pcdOverlay, leather, 'swap-leather-mid', flipMs);
			let finished = false;
			const finish = () => {
				if (finished) return;
				finished = true;
				window.setTimeout(() => {
					try {
						pcdOverlay.classList.remove('is-ready', 'is-turning-leather', 'stage-leather', 'swap-leather-right', 'swap-leather-mid');
						pcdOverlay.classList.add('is-preloading');
						pcdOverlay.style.opacity = '';
					} catch {}
					try {
						document.body.classList.remove('projects-contact-double-active', 'projects-contact-flipping');
					} catch {}
					try { done && done(); } catch {}
				}, settleMs);
			};
			try {
				leather.addEventListener('animationend', (e) => {
					if (!e || e.target !== leather) return;
					if (e.animationName && e.animationName !== 'pageRightToLeft') return;
					finish();
				});
			} catch {}
			window.setTimeout(finish, flipMs + 200);
		}
		// Even faster close (book appears sooner)
		const CLOSE_MS = 800;
		const CLOSE_MS_DESKTOP = 2000;
		const SHRINK_MS_DESKTOP = 520;
		const HOME_TURN_MS = 2000;
		const LEAF_MS = 1400;
		const LEAF_SETTLE_MS = 240;
		const LEAF_STAGGER = LEAF_MS + LEAF_SETTLE_MS;
		const PCD_FLIP_MS = 1800;
		const PCD_SETTLE_MS = 200;
		const SLIDE_MS = 520;
		const MORPH_TEXT = 'MIT AI UNIVERS';
		// Slightly slower, still one letter at a time (non left-to-right).
		const MORPH_OPTS = { stepMs: 55, easeInOut: true, flickerSteps: 3, flickerMs: 16, orderMode: 'random' };
		const MORPH_OPTS_DESKTOP = { stepMs: 34, easeInOut: true, flickerSteps: 2, flickerMs: 12, orderMode: 'random' };
		const RISE_MS = 900;
		const RISE_MS_DESKTOP = 560;
		const GLITCH_MS = 460;
		const GLITCH_MS_DESKTOP = 680;
		const NAV_MS = 140;
		const BASE_SHIFT_Y = 0;
		const HANDOFF_MS = 240;

		function ensureRevealFrame(overlay) {
			try {
				let wrap = overlay.querySelector('.ai-universe-reveal');
				if (!wrap) {
					wrap = document.createElement('div');
					wrap.className = 'ai-universe-reveal';
					wrap.innerHTML = `<iframe src="ai-universe.html?preview=1&reveal=1" title="AI Universe (reveal)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>`;
					overlay.appendChild(wrap);
				}
				return wrap.querySelector('iframe');
			} catch {
				return null;
			}
		}

		function ensureMeasureFrame(overlay) {
			try {
				let fr = overlay.querySelector('iframe.ai-universe-measure');
				if (fr) return fr;
				fr = document.createElement('iframe');
				fr.className = 'ai-universe-measure';
				// preview=1 prevents normal enter/morph scripts; measure=1 makes the iframe postMessage its h1 position.
				fr.src = 'ai-universe.html?preview=1&measure=1';
				fr.title = 'AI universe measure (hidden)';
				fr.tabIndex = -1;
				fr.setAttribute('aria-hidden', 'true');
				fr.style.position = 'fixed';
				fr.style.inset = '0';
				fr.style.width = '100vw';
				fr.style.height = (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('height', '100dvh')) ? '100dvh' : '100vh';
				fr.style.border = '0';
				fr.style.opacity = '0';
				fr.style.pointerEvents = 'none';
				fr.style.zIndex = '-1';
				overlay.appendChild(fr);
				return fr;
			} catch {
				return null;
			}
		}

		function waitForAiHeadlineRect(measureFrame, done) {
			let finished = false;
			const finish = (val) => {
				if (finished) return;
				finished = true;
				try { window.removeEventListener('message', onMsg); } catch {}
				try { done && done(val); } catch {}
			};
			const onMsg = (e) => {
				const d = e && e.data;
				if (!d || typeof d !== 'object') return;
				if (d.__msk !== 'ai_universe_measure') return;
				const r = d.rect;
				if (!r || typeof r !== 'object') return;
				if (typeof r.x !== 'number' || typeof r.y !== 'number' || typeof r.w !== 'number' || typeof r.h !== 'number') return;
				finish(r);
			};
			window.addEventListener('message', onMsg);

			// Ask the iframe to report *now* (avoids missing an earlier postMessage).
			try {
				const win = measureFrame && measureFrame.contentWindow;
				if (win) win.postMessage({ __msk: 'ai_universe_measure_req' }, '*');
			} catch {}

			// Retry a few times (iframe load timing can vary).
			let tries = 0;
			const retry = () => {
				if (finished) return;
				tries += 1;
				try {
					const win = measureFrame && measureFrame.contentWindow;
					if (win) win.postMessage({ __msk: 'ai_universe_measure_req' }, '*');
				} catch {}
				if (tries < 6) window.setTimeout(retry, 140);
			};
			window.setTimeout(retry, 60);

			// Absolute timeout: continue even if iframe never reports.
			window.setTimeout(() => finish(null), 1600);
		}

		function riseTitleToAiHeadline(titleEl, measureFrame, done) {
			if (!titleEl) { try { done && done(); } catch {} return; }
			// Fail-safe: if we can't measure, don't block the transition.
			if (!measureFrame) { try { done && done(); } catch {} return; }

			let doneCalled = false;
			const safeDone = () => {
				if (doneCalled) return;
				doneCalled = true;
				try { done && done(); } catch {}
			};

			waitForAiHeadlineRect(measureFrame, (targetRect) => {
				if (!targetRect) { safeDone(); return; }

				// Wait for the final "morphed" layout to settle.
				requestAnimationFrame(() => {
					requestAnimationFrame(() => {
						const r0 = getMatrixTextBounds(titleEl) || titleEl.getBoundingClientRect();
						const curCx = r0.x + (r0.w / 2);
						const curCy = r0.y + (r0.h / 2);
						const tgtCx = targetRect.x + (targetRect.w / 2);
						const tgtCy = targetRect.y + (targetRect.h / 2);
						const dx = Math.round(tgtCx - curCx);
						const dy = Math.round(tgtCy - curCy);
						const s = (r0.w > 1) ? (targetRect.w / r0.w) : 1;

						// Animate by updating the CSS variable used in transform.
						titleEl.style.setProperty('--aiTitleShiftX', `${dx}px`);
						titleEl.style.setProperty('--aiTitleShiftY', `${BASE_SHIFT_Y + dy}px`);
						titleEl.style.setProperty('--aiTitleScale', `${Math.max(0.6, Math.min(1.8, s)).toFixed(4)}`);

						let finished = false;
						const finish = () => {
							if (finished) return;
							finished = true;
							try { titleEl.removeEventListener('transitionend', onEnd); } catch {}
							safeDone();
						};
						const onEnd = (e) => {
							if (!e || e.propertyName !== 'transform') return;
							finish();
						};
						try { titleEl.addEventListener('transitionend', onEnd, { once: true }); } catch {}
						window.setTimeout(finish, (isDesktopAiClose() ? RISE_MS_DESKTOP : RISE_MS) + 120);
					});
				});
			});
		}

		function ensureOverlay() {
			let overlay = document.querySelector('.ai-close-transition');
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'ai-close-transition';
				overlay.innerHTML = `
					<div class="ai-close ai-close--opened" aria-hidden="true">
						<main class="home-notebook" role="main" aria-label="Closing book transition">
							<div class="home-notebook__pages" aria-hidden="true"></div>
							<div class="home-notebook__cover" aria-hidden="true">
								<div class="home-notebook__cover-front" aria-hidden="true">
									<h1 class="home-notebook__title home-notebook__title--image" data-text="Mikkels notesbog"><span class="home-notebook__title-text">Mikkels notesbog</span><img class="home-notebook__title-img" src="assets/Mikkels%20notesbog%20.webp" alt="" width="1536" height="1024" decoding="async"></h1>
								</div>
								<div class="home-notebook__cover-back" aria-hidden="true"><div class="ai-back-title" aria-hidden="true">MIT AI UNIVERS</div></div>
							</div>
							<div class="home-notebook__leaf-fan" aria-hidden="true"></div>
							<div class="home-notebook__spread" aria-hidden="true"></div>
						</main>
					</div>
					<div class="ai-close ai-close--closed" aria-hidden="true">
						<main class="home-notebook" role="main" aria-label="Closed book transition">
							<div class="home-notebook__pages" aria-hidden="true"></div>
							<div class="home-notebook__cover" aria-hidden="true">
								<div class="home-notebook__cover-front" aria-hidden="true"></div>
								<div class="home-notebook__cover-back" aria-hidden="true"></div>
							</div>
							<div class="home-notebook__leaf-fan" aria-hidden="true"></div>
							<h1 class="home-notebook__title" data-text="Mikkels notesbog"><span class="home-notebook__title-text">Mikkels notesbog</span><img class="home-notebook__title-img" src="assets/Mikkels%20notesbog%20.webp" alt="" width="1536" height="1024" decoding="async"></h1>
						</main>
						<div class="ai-back-title" aria-hidden="true">MIT AI UNIVERS</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			try {
				const openedCover = overlay.querySelector('.ai-close--opened .home-notebook__cover');
				if (openedCover && !openedCover.querySelector('.home-notebook__cover-front')) {
					const front = document.createElement('div');
					front.className = 'home-notebook__cover-front';
					front.setAttribute('aria-hidden', 'true');
					const existingTitle = overlay.querySelector('.ai-close--opened .home-notebook__title');
					if (existingTitle) {
						existingTitle.classList.add('home-notebook__title--image');
						front.appendChild(existingTitle);
					}
					openedCover.insertBefore(front, openedCover.firstChild);
				}
			} catch {}
			try {
				const back = overlay.querySelector('.ai-close--opened .home-notebook__cover-back');
				if (back && !back.querySelector('.ai-back-title')) {
					const t = document.createElement('div');
					t.className = 'ai-back-title';
					t.setAttribute('aria-hidden', 'true');
					t.textContent = 'MIT AI UNIVERS';
					back.appendChild(t);
				}
			} catch {}
			return overlay;
		}

		function ensureOpenedBackTitle(overlay) {
			if (!overlay) return null;
			const back = overlay.querySelector('.ai-close--opened .home-notebook__cover-back');
			if (!back) return overlay.querySelector('.ai-close--closed .ai-back-title');
			let title = back.querySelector('.ai-back-title');
			if (!title) {
				title = overlay.querySelector('.ai-close--opened .ai-back-title');
				if (title) back.appendChild(title);
			}
			if (!title) {
				title = document.createElement('div');
				title.className = 'ai-back-title';
				title.setAttribute('aria-hidden', 'true');
				back.appendChild(title);
			}
			title.classList.remove('is-matrix', 'is-rising');
			title.textContent = 'MIT AI UNIVERS';
			try {
				title.style.removeProperty('--aiTitleShiftX');
				title.style.removeProperty('--aiTitleShiftY');
				title.style.removeProperty('--aiTitleScale');
				title.style.left = '';
				title.style.top = '';
				title.style.transform = '';
				title.style.position = '';
			} catch {}
			return title;
		}

		function ensureHomeBookThickness(overlay) {
			if (!overlay) return;
			const book = overlay.querySelector('.ai-close--opened .home-notebook');
			const cover = overlay.querySelector('.ai-close--opened .home-notebook__cover');
			if (!cover) return;
			const addPart = (parent, className, where) => {
				if (!parent || parent.querySelector('.' + className)) return null;
				const el = document.createElement('div');
				el.className = className;
				el.setAttribute('aria-hidden', 'true');
				if (where === 'start') parent.insertBefore(el, parent.firstChild);
				else parent.appendChild(el);
				return el;
			};
			if (book) addPart(book, 'home-notebook__book-shadow', 'start');
			addPart(cover, 'home-notebook__page-block', 'start');
			addPart(cover, 'home-notebook__spine');
			addPart(cover, 'home-notebook__fore-edge');
			addPart(cover, 'home-notebook__head-edge');
			addPart(cover, 'home-notebook__tail-edge');
			const front = cover.querySelector('.home-notebook__cover-front');
			if (front) addPart(front, 'home-notebook__spine-band');
			if (!cover.querySelector('.home-notebook__page-stack')) {
				const stack = document.createElement('div');
				stack.className = 'home-notebook__page-stack';
				stack.setAttribute('aria-hidden', 'true');
				for (let i = 0; i < 10; i++) {
					const leaf = document.createElement('div');
					leaf.className = 'home-notebook__page-leaf';
					leaf.setAttribute('aria-hidden', 'true');
					leaf.style.setProperty('--i', String(i));
					stack.appendChild(leaf);
				}
				cover.insertBefore(stack, cover.firstChild);
			}
		}

		function promoteOpenedBackTitle(overlay, titleEl) {
			const host = overlay && overlay.querySelector('.ai-close--closed');
			if (!host || !titleEl) return titleEl;
			const spare = host.querySelector(':scope > .ai-back-title');
			if (spare && spare !== titleEl) spare.remove();
			host.appendChild(titleEl);
			return titleEl;
		}

		function stopMatrixRain(overlay) {
			try {
				if (overlay && overlay._mskMatrixRainStop) overlay._mskMatrixRainStop();
			} catch {}
		}

		function spawnMatrixRain(overlay) {
			if (!overlay) return null;
			stopMatrixRain(overlay);
			let canvas = overlay.querySelector('canvas.ai-matrix-rain');
			if (!canvas) {
				canvas = document.createElement('canvas');
				canvas.className = 'ai-matrix-rain';
				canvas.setAttribute('aria-hidden', 'true');
				overlay.appendChild(canvas);
			}
			const ctx = canvas.getContext('2d');
			if (!ctx) return canvas;
			const glyphs = '01ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789';
			const fit = () => {
				const dpr = Math.min(window.devicePixelRatio || 1, 2);
				const w = Math.max(1, overlay.clientWidth || window.innerWidth);
				const h = Math.max(1, overlay.clientHeight || window.innerHeight);
				canvas.width = Math.round(w * dpr);
				canvas.height = Math.round(h * dpr);
				canvas.style.width = w + 'px';
				canvas.style.height = h + 'px';
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				return { w, h };
			};
			let { w, h } = fit();
			const fontSize = Math.max(14, Math.round(w / 72));
			const colCount = Math.ceil(w / fontSize);
			const drops = Array.from({ length: colCount }, () => (Math.random() * h) / fontSize);
			const trails = Array.from({ length: colCount }, () => []);
			let running = true;
			const tick = () => {
				if (!running) return;
				if (!overlay.classList.contains('is-raining') && !overlay.classList.contains('is-glitching')) {
					running = false;
					return;
				}
				ctx.clearRect(0, 0, w, h);
				ctx.font = `700 ${fontSize}px "Courier New", "Lucida Console", monospace`;
				ctx.textBaseline = 'top';
				for (let i = 0; i < colCount; i++) {
					const ch = glyphs.charAt((Math.random() * glyphs.length) | 0);
					const trail = trails[i];
					trail.unshift(ch);
					if (trail.length > 16) trail.length = 16;
					const x = i * fontSize;
					const headY = drops[i] * fontSize;
					for (let t = 0; t < trail.length; t++) {
						const y = headY - t * fontSize;
						if (y < -fontSize || y > h) continue;
						const a = t === 0 ? 1 : Math.max(0.08, 1 - t / 15);
						if (t === 0) {
							ctx.shadowColor = '#66ff99';
							ctx.shadowBlur = 14;
							ctx.fillStyle = '#e8ffe8';
						} else {
							ctx.shadowBlur = 0;
							ctx.fillStyle = `rgba(0,255,102,${a})`;
						}
						ctx.fillText(trail[t], x, y);
					}
					drops[i] += 0.85 + (i % 5) * 0.08;
					if (headY > h && Math.random() > 0.92) drops[i] = -Math.random() * 12;
				}
				overlay._mskMatrixRainRaf = window.requestAnimationFrame(tick);
			};
			overlay._mskMatrixRainStop = () => {
				running = false;
				try { window.cancelAnimationFrame(overlay._mskMatrixRainRaf); } catch {}
				try { ctx.clearRect(0, 0, w, h); } catch {}
			};
			tick();
			return canvas;
		}

		// Pre-warm the overlay so the first click is instant.
		let didPrewarm = false;
		function prewarmOverlay() {
			if (didPrewarm) return;
			didPrewarm = true;
			try {
				const overlay = ensureOverlay();
				if (isDesktopAiClose()) {
					const source = getAiCloseSource();
					if (source && source.mode === 'pages') {
						ensureAiPcdLayer(overlay, source);
					}
				}
			} catch {}
		}

		function startAiClose(targetHref) {
			const body = document.body;
			if (!body || body.classList.contains('ai-close-active')) return;

			try {
				// Ensure we already have the overlay in DOM (prewarm does this too).
				prewarmOverlay();
			} catch {}

			const overlay = ensureOverlay();
			const source = getAiCloseSource();
			const desktop = isDesktopAiClose() || (isTabletAiHome() && source.mode === 'book');
			const extraLeaves = desktop && source.mode === 'pages' ? Math.max(0, source.pages - 1) : 0;
			const isHomeTurn = desktop && source.mode === 'book';
			const useNativeProjectsPcd = desktop && source.kind === 'projects' && typeof window.mskPlayProjectsContactPages === 'function';
			const pcdFlips = !desktop || source.mode !== 'pages' || useNativeProjectsPcd
				? 0
				: (source.kind === 'about' ? 2 : 1);
			const pagesMs = pcdFlips ? (pcdFlips * PCD_FLIP_MS + PCD_SETTLE_MS) : 0;
			const closeMs = !desktop
				? CLOSE_MS
				: (isHomeTurn ? HOME_TURN_MS : (pagesMs + CLOSE_MS_DESKTOP));
			const shrinkMs = desktop && !isHomeTurn ? SHRINK_MS_DESKTOP : 0;
			// Lazy-create these later (they're heavy).
			let measureFrame = null;
			let revealFrame = null;

			// Reset any previous run state.
			try {
				overlay.classList.remove(
					'is-ready',
					'is-closing',
					'ai-show-back',
					'ai-cover-shut',
					'is-shrinking',
					'show-closed',
					'is-sliding',
					'is-glitching',
					'is-raining',
					'book-gone',
					'reveal-ai',
					'handoff',
					'ai-close--match-home',
					'ai-close--from-home',
					'ai-close--from-pages',
					'ai-pcd-active'
				);
				stopMatrixRain(overlay);
				clearAiCloseLeaves(overlay);
			} catch {}
			if (desktop) {
				try { overlay.classList.add('ai-close--match-home'); } catch {}
				try { overlay.classList.add(isHomeTurn ? 'ai-close--from-home' : 'ai-close--from-pages'); } catch {}
				try { overlay.style.setProperty('--aiExtraLeaves', String(extraLeaves)); } catch {}
				try { overlay.style.setProperty('--aiCoverDelay', '0ms'); } catch {}
				if (isHomeTurn) {
					try { overlay.style.setProperty('--aiHomeTurnMs', `${HOME_TURN_MS}ms`); } catch {}
				}
				try { ensureOpenedBackTitle(overlay); } catch {}
				if (isHomeTurn) {
					try { ensureHomeBookThickness(overlay); } catch {}
				}
				if (!isHomeTurn) {
					try {
						overlay.querySelectorAll('iframe.ai-close-page-frame').forEach((el) => el.remove());
						const currentSrc = aiClosePreviewSrc(window.location.href);
						const putFrame = (host, href, opts) => {
							if (!host) return null;
							if (!(opts && opts.allowMany) && host.querySelector('iframe.ai-close-page-frame')) return null;
							const src = aiClosePreviewSrc(href);
							if (!src) return null;
							const fr = document.createElement('iframe');
							fr.className = 'ai-close-page-frame';
							if (opts && opts.className) fr.classList.add(opts.className);
							fr.src = src;
							fr.title = 'Notebook page';
							fr.tabIndex = -1;
							fr.setAttribute('aria-hidden', 'true');
							if (opts && opts.active) fr.classList.add('is-under-active');
							host.appendChild(fr);
							return fr;
						};
						const spread = overlay.querySelector('.ai-close--opened .home-notebook__spread');
						const coverFront = overlay.querySelector('.ai-close--opened .home-notebook__cover-front');
						const endSrc = pcdFlips ? 'contact.html' : currentSrc;
						putFrame(spread, endSrc, { active: true });
						putFrame(coverFront, endSrc);
						if (pcdFlips) ensureAiPcdLayer(overlay, source);
					} catch {}
				}
			}

			body.style.overflow = 'hidden';

			// Tell the destination page to play the same headline morph on load.
			try {
				window.sessionStorage.setItem('ai_universe_matrix_headline', MORPH_TEXT);
				window.sessionStorage.setItem('ai_universe_matrix_ts', String(Date.now()));
				// Also trigger a smooth background "enter" on the destination page.
				window.sessionStorage.setItem('ai_universe_enter', '1');
			} catch {}

			// IMPORTANT: show the overlay first, THEN hide the page.
			// Otherwise there's a split-second where everything is hidden and looks blank.
			if (!useNativeProjectsPcd) {
				overlay.classList.add('is-ready');
				if (pcdFlips) overlay.classList.add('ai-pcd-active');
				requestAnimationFrame(() => {
					body.classList.add('ai-close-active');
					requestAnimationFrame(() => {
						if (!pcdFlips) overlay.classList.add('is-closing');
					});
				});
			}

			const beginCenteredBookSequence = () => {
				try {
					let titleEl = desktop
						? (overlay.querySelector('.ai-close--opened .home-notebook__cover-back .ai-back-title')
							|| overlay.querySelector('.ai-close--closed .ai-back-title'))
						: overlay.querySelector('.ai-close--closed .ai-back-title');
					if (!titleEl) return;
					window.setTimeout(() => {
						try {
							// Styling hooks (do NOT change font globally; per-letter spans handle that).
							titleEl.classList.add('is-matrix');
							if (desktop) {
								try {
									overlay.classList.add('is-raining');
									spawnMatrixRain(overlay);
								} catch {}
							}
							// One letter at a time.
							matrixMorphText(titleEl, MORPH_TEXT, {
								...(desktop ? MORPH_OPTS_DESKTOP : MORPH_OPTS),
								lockedClass: 'matrix-char',
								dropClass: 'matrix-drop',
								onComplete: () => {
									// 1) As soon as the text is fully morphed: make the BOOK glitch away immediately.
									try {
										if (desktop) titleEl = promoteOpenedBackTitle(overlay, titleEl) || titleEl;
										overlay.classList.add('is-glitching');
									} catch {}

									// 2) Only AFTER the book is gone: move the text up to the subpage headline position.
									const afterBookGone = () => {
										try { titleEl.classList.add('is-rising'); } catch {}
										// Ensure starting shift is known for the delta calc.
										try {
											titleEl.style.setProperty('--aiTitleShiftX', `0px`);
											titleEl.style.setProperty('--aiTitleShiftY', `${BASE_SHIFT_Y}px`);
											titleEl.style.setProperty('--aiTitleScale', `1`);
										} catch {}

										measureFrame = measureFrame || ensureMeasureFrame(overlay);
										riseTitleToAiHeadline(titleEl, measureFrame, () => {
											// 3) Reveal the AI page behind, then hand off the title into the infobox headline.
											try { overlay.classList.add('reveal-ai'); } catch {}
											revealFrame = revealFrame || ensureRevealFrame(overlay);

											// Make the infobox headline match the EXACT end position/size of the moving title.
											try {
											const r = getMatrixTextBounds(titleEl) || titleEl.getBoundingClientRect();
											const snapped = {
												x: Math.round(r.x),
												y: Math.round(r.y),
												w: Math.round(r.w ?? r.width),
												h: Math.round(r.h ?? r.height)
											};
												const payload = {
													__msk: 'ai_reveal_set_headline_rect',
												rect: snapped,
													vw: mskViewportSize().w,
													vh: mskViewportSize().h
												};
											revealFrame && revealFrame.contentWindow && revealFrame.contentWindow.postMessage(payload, '*');
											} catch {}

										const waitRectAppliedThenHandoff = () => {
											let doneOnce = false;
											const finish = () => {
												if (doneOnce) return;
												doneOnce = true;
												try { window.removeEventListener('message', onMsg); } catch {}
												// show reveal headline, then fade out overlay title in the next frame
												try { revealFrame && revealFrame.contentWindow && revealFrame.contentWindow.postMessage({ __msk: 'ai_reveal_show_headline' }, '*'); } catch {}
												requestAnimationFrame(() => {
													try { overlay.classList.add('handoff'); } catch {}
												});
											};
											const onMsg = (e) => {
												const d = e && e.data;
												if (!d || typeof d !== 'object') return;
												if (d.__msk !== 'ai_reveal_rect_applied') return;
												finish();
											};
											window.addEventListener('message', onMsg);
											window.setTimeout(finish, 220); // fallback if ack is missed
										};

										const trySetRect = () => {
											try {
												const r = getMatrixTextBounds(titleEl) || titleEl.getBoundingClientRect();
												const payload = {
													__msk: 'ai_reveal_set_headline_rect',
													rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w ?? r.width), h: Math.round(r.h ?? r.height) },
													vw: mskViewportSize().w,
													vh: mskViewportSize().h
												};
												revealFrame && revealFrame.contentWindow && revealFrame.contentWindow.postMessage(payload, '*');
											} catch {}
										};

										waitRectAppliedThenHandoff();
										trySetRect();

											try {
												if (revealFrame) {
												// If not loaded yet, wait once then re-send rect.
												revealFrame.addEventListener('load', () => trySetRect(), { once: true });
												}
											} catch {}

											// Tell destination page: headline is already aligned on-screen.
											try { window.sessionStorage.setItem('ai_universe_aligned', '1'); } catch {}

											// Navigate shortly after handoff.
											window.setTimeout(() => {
												window.location.href = targetHref;
											}, HANDOFF_MS + NAV_MS);
										});
									};

									// Prefer real animation end (no guessing). Fallback to timeout.
									try {
										const bookEl = overlay.querySelector(desktop
											? '.ai-close--opened .home-notebook'
											: '.ai-close--closed .home-notebook');
										const glitchMs = desktop ? GLITCH_MS_DESKTOP : GLITCH_MS;
										if (bookEl) {
											const onEnd = (e) => {
												if (!e || (e.animationName !== 'matrixGlitchAway' && e.animationName !== 'matrixDigitalDissolve')) return;
												try { overlay.classList.add('book-gone'); } catch {}
												try { bookEl.removeEventListener('animationend', onEnd); } catch {}
												afterBookGone();
											};
											bookEl.addEventListener('animationend', onEnd);
											// Hard fallback in case animationend doesn't fire.
											window.setTimeout(() => {
												try { overlay.classList.add('book-gone'); } catch {}
												try { bookEl.removeEventListener('animationend', onEnd); } catch {}
												afterBookGone();
											}, glitchMs + 80);
											return;
										}
									} catch {}

									window.setTimeout(afterBookGone, (desktop ? GLITCH_MS_DESKTOP : GLITCH_MS) + 80);
								}
							});
						} catch {}
					}, desktop ? 0 : Math.max(0, SLIDE_MS));
				} catch {}
			};

			let coverClosedDone = false;
			const afterCoverClosed = () => {
				if (coverClosedDone) return;
				coverClosedDone = true;
				if (desktop) {
					overlay.classList.add('ai-cover-shut');
					if (isHomeTurn) {
						overlay.classList.add('show-closed');
						beginCenteredBookSequence();
						return;
					}
					requestAnimationFrame(() => {
						requestAnimationFrame(() => overlay.classList.add('is-shrinking'));
					});
					window.setTimeout(() => {
						overlay.classList.add('show-closed');
						beginCenteredBookSequence();
					}, shrinkMs);
					return;
				}
				overlay.classList.add('show-closed');
				requestAnimationFrame(() => {
					overlay.classList.add('is-sliding');
				});
				beginCenteredBookSequence();
			};

			const armCoverCloseTimers = () => {
				const backAt = isHomeTurn
					? Math.round(HOME_TURN_MS * 0.36)
					: Math.round(CLOSE_MS_DESKTOP * 0.36);
				window.setTimeout(() => {
					try { overlay.classList.add('ai-show-back'); } catch {}
				}, backAt);
				try {
					const coverEl = overlay.querySelector('.ai-close--opened .home-notebook__cover');
					const flipName = isHomeTurn ? 'aiBookTurnOver' : 'aiCoverCloseDesktop';
					if (coverEl) {
						const onFlipEnd = (e) => {
							if (!e || e.animationName !== flipName) return;
							try { coverEl.removeEventListener('animationend', onFlipEnd); } catch {}
							afterCoverClosed();
						};
						coverEl.addEventListener('animationend', onFlipEnd);
					}
				} catch {}
				window.setTimeout(afterCoverClosed, (isHomeTurn ? HOME_TURN_MS : CLOSE_MS_DESKTOP) + 32);
			};

			const beginCoverClose = () => {
				try {
					overlay.classList.add('is-closing', 'ai-show-back', 'ai-cover-shut');
					overlay.classList.remove('ai-pcd-active');
				} catch {}
				afterCoverClosed();
			};

			if (desktop) {
				if (useNativeProjectsPcd) {
					window.mskPlayProjectsContactPages((pcdOverlay) => {
						playLeatherOnPcd(pcdOverlay, PCD_FLIP_MS, PCD_SETTLE_MS, () => {
							body.classList.add('ai-close-active');
							overlay.classList.add('is-ready');
							beginCoverClose();
						});
					});
				} else if (pcdFlips) {
					requestAnimationFrame(() => {
						requestAnimationFrame(() => {
							playAiPcdThen(overlay, source, PCD_FLIP_MS, PCD_SETTLE_MS, beginCoverClose);
						});
					});
				} else {
					armCoverCloseTimers();
				}
			} else {
				window.setTimeout(afterCoverClosed, closeMs);
			}
		}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (hrefAttr !== 'ai-universe.html') return;
			// If already on AI page, allow default.
			try {
				const path = (window.location.pathname || '').toLowerCase();
				if (path.endsWith('/ai-universe.html') || path.endsWith('ai-universe.html')) return;
			} catch {}
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			try { e.stopImmediatePropagation(); } catch {}
			try { closeMobileBurgerMenu(true); } catch {}
			startAiClose(a.href);
		}, true);

		// Prewarm ASAP after load (doesn't show anything, just builds DOM/iframes).
		try {
			if ('requestIdleCallback' in window) {
				window.requestIdleCallback(() => prewarmOverlay(), { timeout: 800 });
			} else {
				window.setTimeout(prewarmOverlay, 0);
			}
		} catch {}
	})();

	// On the AI Universe page: play the same Matrix headline morph on load.
	(function initAiUniverseHeadlineMatrix() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/ai-universe.html') && !path.endsWith('ai-universe.html')) return;
		} catch {
			return;
		}

		// If this page is loaded as a hidden "measure" iframe, report the headline position and stop.
		try {
			const qs = new URLSearchParams(window.location.search || '');
			if (qs.get('measure') === '1') {
				const send = () => {
					try {
						window.scrollTo(0, 0);
						const h1 = document.getElementById('ai-universe-headline') || document.querySelector('.ai-universe-page h1');
						if (!h1) return;
						// Measure using the SAME visual style as the final matrix headline.
						try { h1.classList.add('matrix-headline'); } catch {}
						// Ensure identical glyph spacing (per-letter spans) for measurement too.
						try { renderMatrixHeadline(h1, h1.textContent); } catch {}
						const r = getMatrixTextBounds(h1) || h1.getBoundingClientRect();
						window.parent && window.parent.postMessage({
							__msk: 'ai_universe_measure',
							rect: { x: r.x, y: r.y, w: r.w ?? r.width, h: r.h ?? r.height },
							vw: mskViewportSize().w,
							vh: mskViewportSize().h
						}, '*');
					} catch {}
				};
				// Respond on load, and also when the parent explicitly requests a measurement.
				try {
					window.addEventListener('message', (e) => {
						const d = e && e.data;
						if (!d || typeof d !== 'object') return;
						if (d.__msk !== 'ai_universe_measure_req') return;
						requestAnimationFrame(() => requestAnimationFrame(send));
					});
				} catch {}
				requestAnimationFrame(() => requestAnimationFrame(send));
				return;
			}
		} catch {}

		// Live page: always the same finished look. Matrix morph lives in the book overlay only.
		// Reload must not change headline color, letters, or replay scramble/enter.
		try {
			const qs = new URLSearchParams(window.location.search || '');
			if (qs.get('preview') === '1' || qs.get('reveal') === '1') return;
		} catch {}

		const h1 = document.getElementById('ai-universe-headline') || document.querySelector('.ai-universe-page h1');
		if (h1) {
			try { h1.classList.add('matrix-headline'); } catch {}
			try {
				h1.style.transform = '';
				h1.style.transition = '';
				h1.style.willChange = '';
			} catch {}
			renderMatrixHeadline(h1, 'MIT AI UNIVERS');
		}

		try {
			window.sessionStorage.removeItem('ai_universe_matrix_headline');
			window.sessionStorage.removeItem('ai_universe_matrix_ts');
			window.sessionStorage.removeItem('ai_universe_enter');
			window.sessionStorage.removeItem('ai_universe_aligned');
			window.sessionStorage.removeItem('ai_universe_from_rect');
		} catch {}
	})();

	// Kontakt -> Projekter: flip TWO pages fast (hint of "Om mig" in-between),
	// but this time it's the LEFT page that flips to the RIGHT.
	(function initContactToProjectsDoubleFlip() {
		try {
			const path = (window.location.pathname || '').toLowerCase();
			if (!path.endsWith('/contact.html') && !path.endsWith('contact.html')) return;
		} catch {
			return;
		}

		const NAV_MS = 140;

		function ensureOverlay() {
			let overlay = document.querySelector('.contact-projects-transition');
			if (!overlay) {
				overlay = document.createElement('div');
				overlay.className = 'contact-projects-transition cp-stage-contact';
				overlay.innerHTML = `
					<div class="cp-turn" aria-hidden="true">
						<div class="cp-under cp-under--left">
							<iframe class="cp-frame cp-frame--left cp-under-frame cp-under-frame--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="cp-frame cp-frame--left cp-under-frame cp-under-frame--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="cp-frame cp-frame--left cp-under-frame cp-under-frame--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (left)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>
						<div class="cp-under cp-under--right">
							<iframe class="cp-frame cp-frame--right cp-under-frame cp-under-frame--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (right)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="cp-frame cp-frame--right cp-under-frame cp-under-frame--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (right)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							<iframe class="cp-frame cp-frame--right cp-under-frame cp-under-frame--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
						</div>

						<!-- Flip 1: Contact -> About (left page flips right)
						     Turning sheet shows Kontakt LEFT until seam, then Om mig RIGHT (CV/udmærkelser). -->
						<div class="cp-flip cp-flip--one">
							<div class="cp-flip__content cp-flip__content--normal" aria-hidden="true">
								<iframe class="cp-frame cp-frame--left cp-flip-frame cp-flip1-front--contact" src="contact.html?preview=1&v=${window.mskAssetV || ''}" title="Kontakt (left on turning sheet, before seam)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="cp-flip__content cp-flip__content--mirrored" aria-hidden="true">
								<iframe class="cp-frame cp-frame--right cp-flip-frame cp-flip1-back--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (right on turning sheet, after seam)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>

						<!-- Flip 2: About -> Projects (left page flips right)
						     Turning sheet shows Om mig LEFT until seam, then Projekter RIGHT. -->
						<div class="cp-flip cp-flip--two">
							<div class="cp-flip__content cp-flip__content--normal" aria-hidden="true">
								<iframe class="cp-frame cp-frame--left cp-flip-frame cp-flip2-front--about" src="about.html?preview=1&v=${window.mskAssetV || ''}" title="Om mig (left on turning sheet, before seam)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
							<div class="cp-flip__content cp-flip__content--mirrored" aria-hidden="true">
								<iframe class="cp-frame cp-frame--right cp-flip-frame cp-flip2-back--projects" src="projects.html?preview=1&v=${window.mskAssetV || ''}" title="Projekter (right on turning sheet, after seam)" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>
							</div>
						</div>
					</div>
				`;
				document.body.appendChild(overlay);
			}
			return overlay;
		}

		function startDoubleFlipToProjects(targetHref) {
			const body = document.body;
			if (body.classList.contains('cp-flipping') || document.querySelector('.contact-projects-transition')) return;

			try {
				const old = document.querySelector('.contact-projects-transition');
				if (old) old.remove();
			} catch {}

			const overlay = ensureOverlay();
			const FLIP_MS = getCssVarMsFromEl(overlay, '--pageFlipMs', 1200);
			const FLIP2_START_MS = Math.round(FLIP_MS * 0.62); // overlap

			function scheduleAtAngle(flipEl, triggerDeg, fn, fallbackMs) {
				let done = false;
				function fire() {
					if (done) return;
					done = true;
					try { fn(); } catch {}
				}
				// Angle-based detection (0 -> 180, seam at 90)
				function tick(startAt) {
					if (done) return;
					try {
						const ang = angleDegFromMatrix3d(window.getComputedStyle(flipEl).transform);
						if (typeof ang === 'number' && ang >= triggerDeg) {
							fire();
							return;
						}
					} catch {}
					const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
					if ((now - startAt) >= fallbackMs) {
						fire();
						return;
					}
					requestAnimationFrame(() => tick(startAt));
				}
				function startWatcher() {
					const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
					requestAnimationFrame(() => tick(startAt));
				}
				// Anchor watcher close to animation start.
				try {
					let started = false;
					flipEl.addEventListener('animationstart', () => {
						if (started) return;
						started = true;
						startWatcher();
					}, { once: true });
					// Fallback in case animationstart doesn't fire (rare)
					window.setTimeout(() => {
						if (started) return;
						started = true;
						startWatcher();
					}, 0);
				} catch {
					window.setTimeout(fire, fallbackMs);
				}
			}

			// Avoid any iframe "wrong page" flash: only show frames after load.
			try {
				const frames = Array.from(overlay.querySelectorAll('iframe'));
				frames.forEach((fr) => {
					fr.classList.remove('is-loaded');
					fr.addEventListener('load', () => fr.classList.add('is-loaded'), { once: true });
				});
			} catch {}
			overlay.classList.remove(
				'is-ready',
				'turning1',
				'turning2',
				'cp-swap1-mid',
				'cp-swap2-mid',
				'swap-left-to-about',
				'swap-right-to-about',
				'swap-left-to-projects',
				'swap-right-to-projects',
				'cp-stage-contact',
				'cp-stage-about',
				'cp-stage-projects'
			);
			overlay.classList.add('cp-stage-contact');

			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					overlay.classList.add('is-ready');
					body.classList.add('contact-projects-flip-active');
					body.classList.add('cp-flipping');
					body.style.overflow = 'hidden';

							// Trigger slightly BEFORE the visual seam so the design switches earlier.
							const SWAP_DEG = 75;

					// Flip 1 (Contact -> About)
					requestAnimationFrame(() => overlay.classList.add('turning1'));
					// Left side is covered immediately by the turning sheet.
					// Left page lifts immediately -> swap under-left immediately (no flash)
					overlay.classList.add('swap-left-to-about');
					// Switch the right side + turning sheet design at the true visual seam.
					try {
						const flip1 = overlay.querySelector('.cp-flip--one');
						if (flip1) {
									const fb = Math.round(FLIP_MS * 0.5) + 40;
									scheduleAtAngle(flip1, SWAP_DEG, () => overlay.classList.add('swap-right-to-about'), fb);
									scheduleAtAngle(flip1, SWAP_DEG, () => overlay.classList.add('cp-swap1-mid'), fb);
						} else {
							window.setTimeout(() => overlay.classList.add('swap-right-to-about'), Math.round(FLIP_MS * 0.5));
							window.setTimeout(() => overlay.classList.add('cp-swap1-mid'), Math.round(FLIP_MS * 0.5));
						}
					} catch {
						window.setTimeout(() => overlay.classList.add('swap-right-to-about'), Math.round(FLIP_MS * 0.5));
						window.setTimeout(() => overlay.classList.add('cp-swap1-mid'), Math.round(FLIP_MS * 0.5));
					}
					// Stage change slightly after seam.
					window.setTimeout(() => {
						overlay.classList.remove('cp-stage-contact');
						overlay.classList.add('cp-stage-about');
					}, Math.round(FLIP_MS * 0.52));
					// Cleanup flip1 toggles when done.
					window.setTimeout(() => {
						overlay.classList.remove('turning1', 'swap-left-to-about', 'swap-right-to-about', 'cp-swap1-mid');
					}, FLIP_MS);

					// Flip 2 (About -> Projects) starts before flip 1 finishes.
					window.setTimeout(() => {
						overlay.classList.add('turning2');
						// Left page lifts immediately -> swap under-left immediately (no flash)
						overlay.classList.add('swap-left-to-projects');
						try {
							const flip2 = overlay.querySelector('.cp-flip--two');
							if (flip2) {
								const fb = Math.round(FLIP_MS * 0.5) + 40;
										scheduleAtAngle(flip2, SWAP_DEG, () => overlay.classList.add('swap-right-to-projects'), fb);
										scheduleAtAngle(flip2, SWAP_DEG, () => overlay.classList.add('cp-swap2-mid'), fb);
							} else {
								window.setTimeout(() => overlay.classList.add('swap-right-to-projects'), Math.round(FLIP_MS * 0.5));
								window.setTimeout(() => overlay.classList.add('cp-swap2-mid'), Math.round(FLIP_MS * 0.5));
							}
						} catch {
							window.setTimeout(() => overlay.classList.add('swap-right-to-projects'), Math.round(FLIP_MS * 0.5));
							window.setTimeout(() => overlay.classList.add('cp-swap2-mid'), Math.round(FLIP_MS * 0.5));
						}
					}, FLIP2_START_MS);

					window.setTimeout(() => {
						overlay.classList.remove('turning2', 'swap-left-to-projects', 'swap-right-to-projects', 'cp-swap2-mid');
						overlay.classList.remove('cp-stage-about');
						overlay.classList.add('cp-stage-projects');
					}, FLIP2_START_MS + FLIP_MS);

					window.setTimeout(() => {
						window.location.href = targetHref;
					}, FLIP2_START_MS + FLIP_MS + NAV_MS);
				});
			});
		}

		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (hrefAttr !== 'projects.html') return;
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			// Prevent other "to projects" transitions from also running.
			try { e.stopImmediatePropagation(); } catch {}
			startDoubleFlipToProjects(a.href);
		}, true);
	})();

	// Right-edge navigation (since navbar is currently hidden)
	(function initEdgeNav() {
		// Top navbar is now always visible; do not mount edge-nav.
		try {
			if (document.documentElement && document.documentElement.classList.contains('transition-preview')) return;
			const topNav = document.querySelector('.navbar');
			if (topNav && window.getComputedStyle && window.getComputedStyle(topNav).display !== 'none') return;
		} catch {}

		const existing = document.querySelector('.edge-nav');
		if (existing) return;

		const nav = document.createElement('div');
		nav.className = 'edge-nav';
		nav.setAttribute('aria-label', 'Side navigation');

		const handle = document.createElement('div');
		handle.className = 'edge-nav__handle';
		handle.setAttribute('aria-hidden', 'true');

		const panel = document.createElement('div');
		panel.className = 'edge-nav__panel';

		const title = document.createElement('div');
		title.className = 'edge-nav__title';
		title.textContent = 'Menu';

		const links = [
			{ href: 'index.html', text: 'HJEM' },
			{ href: 'projects.html', text: 'PROJEKTER' },
			{ href: 'about.html', text: 'OM MIG' },
			{ href: 'about.html#cv', text: 'CV' },
			{ href: 'about.html#udmaerkelser', text: 'UDMÆRKELSER' },
			{ href: 'contact.html', text: 'KONTAKT' },
			{ href: 'ai-universe.html', text: 'MIT AI UNIVERS' },
		];

		panel.appendChild(title);
		links.forEach(({ href, text }) => {
			const a = document.createElement('a');
			a.className = 'edge-nav__link';
			a.href = href;
			a.textContent = text;
			panel.appendChild(a);
		});

		nav.appendChild(handle);
		nav.appendChild(panel);
		document.body.appendChild(nav);

		const OPEN_PX = 10; // distance from right edge
		let open = false;
		let closeTimer = null;

		function setOpen(next) {
			if (open === next) return;
			open = next;
			nav.classList.toggle('is-open', open);
		}

		function scheduleClose() {
			if (closeTimer) window.clearTimeout(closeTimer);
			closeTimer = window.setTimeout(() => setOpen(false), 220);
		}

		window.addEventListener('mousemove', (e) => {
			// Don't show during book animation; CSS also hides, this is extra safety.
			if (document.body.classList.contains('home-opening-projects') ||
				document.body.classList.contains('home-opening-layout') ||
				document.body.classList.contains('home-opened-projects') ||
				document.body.classList.contains('home-shift-projects')) {
				setOpen(false);
				return;
			}
			const dist = (mskViewportSize().w || window.innerWidth) - e.clientX;
			if (dist <= OPEN_PX) {
				if (closeTimer) window.clearTimeout(closeTimer);
				setOpen(true);
			} else if (open) {
				scheduleClose();
			}
		});

		nav.addEventListener('mouseenter', () => {
			if (closeTimer) window.clearTimeout(closeTimer);
			setOpen(true);
		});
		nav.addEventListener('mouseleave', () => scheduleClose());

		// Keyboard accessibility: open when focused inside.
		nav.addEventListener('focusin', () => setOpen(true));
		nav.addEventListener('focusout', (e) => {
			if (!nav.contains(e.relatedTarget)) scheduleClose();
		});
	})();

	// Projects book-flip transition (works from ALL pages).
	(function initProjectsFlipTransition() {
		const body = document.body;
		if (!body) return;

		function ensureTransitionNotebook() {
			// If we're already on the frontpage, the notebook markup exists.
			let notebook = document.querySelector('main.home-notebook');

			// Otherwise, create a fixed overlay notebook just for the transition.
			let overlay = document.querySelector('.projects-transition');
			if (!notebook) {
				if (!overlay) {
					overlay = document.createElement('div');
					overlay.className = 'projects-transition';
					overlay.innerHTML = `
						<main class="home-notebook" role="main" aria-label="Projekter transition">
							<div class="home-notebook__pages" aria-hidden="true"></div>
							<div class="home-notebook__flip-scene" aria-hidden="true">
								<div class="home-notebook__cover" aria-hidden="true">
									<div class="home-notebook__cover-front" aria-hidden="true"></div>
									<h1 class="home-notebook__title" data-text="Mikkels notesbog"><span class="home-notebook__title-text">Mikkels notesbog</span><img class="home-notebook__title-img" src="assets/Mikkels%20notesbog%20.webp" alt="" width="1536" height="1024" decoding="async"></h1>
									<div class="home-notebook__cover-back" aria-hidden="true"></div>
								</div>
							</div>
							<div class="home-notebook__leaf-fan" aria-hidden="true"></div>
							<div class="home-notebook__spread" aria-hidden="true">
								<iframe
									class="home-notebook__projekter-full"
									src="projects.html?book=1"
									title="Projekter preview"
									loading="eager"
									referrerpolicy="no-referrer"
									tabindex="-1"
								></iframe>
							</div>
						</main>
					`;
					document.body.appendChild(overlay);
				}
				notebook = overlay.querySelector('main.home-notebook');
			}

			// Turn on the home-notebook transition styling even on subpages.
			body.classList.add('home-notebook-page');
			body.classList.add('projects-transition-active');

			const rightFrame = notebook.querySelector('.home-notebook__projekter-full');
			try {
				if (rightFrame && !rightFrame.getAttribute('src')) {
					const warmSrc = rightFrame.getAttribute('data-msk-src') || 'projects.html?book=1';
					rightFrame.setAttribute('src', warmSrc);
				}
			} catch (_) {}
			const cover = notebook.querySelector('.home-notebook__cover');
			if (cover && cover.parentElement && !cover.parentElement.classList.contains('home-notebook__flip-scene')) {
				const scene = document.createElement('div');
				scene.className = 'home-notebook__flip-scene';
				scene.setAttribute('aria-hidden', 'true');
				cover.parentNode.insertBefore(scene, cover);
				scene.appendChild(cover);
			}
			let coverFront = cover ? cover.querySelector('.home-notebook__cover-front') : null;
			if (cover && !coverFront) {
				coverFront = document.createElement('div');
				coverFront.className = 'home-notebook__cover-front';
				coverFront.setAttribute('aria-hidden', 'true');
				cover.insertBefore(coverFront, cover.firstChild);
			}
			let coverBack = cover ? cover.querySelector('.home-notebook__cover-back') : null;
			if (cover && !coverBack) {
				coverBack = document.createElement('div');
				coverBack.className = 'home-notebook__cover-back';
				coverBack.setAttribute('aria-hidden', 'true');
				cover.appendChild(coverBack);
			}
			let clip = coverBack ? coverBack.querySelector('.home-notebook__cover-back-clip') : null;
			if (coverBack && !clip) {
				clip = document.createElement('div');
				clip.className = 'home-notebook__cover-back-clip';
				coverBack.appendChild(clip);
			}
			const title = notebook.querySelector('.home-notebook__title');
			if (coverFront && title && title.parentElement !== coverFront) {
				coverFront.appendChild(title);
			}
			if (title) title.classList.add('home-notebook__title--image');
			let leftFrame = notebook.querySelector('.home-notebook__projekter-left');
			if (clip && !leftFrame) {
				leftFrame = document.createElement('iframe');
				leftFrame.className = 'home-notebook__projekter-left';
				leftFrame.src = 'projects.html?book=1';
				leftFrame.title = 'Projekter preview (left)';
				leftFrame.loading = 'eager';
				leftFrame.referrerPolicy = 'no-referrer';
				leftFrame.tabIndex = -1;
				clip.appendChild(leftFrame);
			} else if (leftFrame && clip && leftFrame.parentElement !== clip) {
				clip.appendChild(leftFrame);
			}

			return { notebook, overlay, rightFrame, leftFrame };
		}

		function injectHomePreviewCSS(doc) {
			if (!doc || !doc.head) return;
			let style = doc.getElementById('home-preview-style');
			if (!style) {
				style = doc.createElement('style');
				style.id = 'home-preview-style';
				doc.head.appendChild(style);
			}
			style.textContent = `
				html.home-preview,
				html.home-preview body {
					margin: 0 !important;
					overflow: hidden !important;
					width: 100vw !important;
					min-width: 100vw !important;
					height: 100vh !important;
				}
			`;
		}

		function prepOneFrame(fr) {
			try {
				if (!fr || !fr.contentDocument) return false;
				const doc = fr.contentDocument;
				doc.documentElement.classList.add('home-preview');
				doc.documentElement.classList.add('home-preview-reveal');
				injectHomePreviewCSS(doc);
				fr.dataset.homePreviewReady = '1';
				return true;
			} catch {
				return false;
			}
		}

		function flattenOpenedProjectsCover() {
			const notebook = document.querySelector('main.home-notebook[aria-label="Forside"]')
				|| document.querySelector('main.home-notebook');
			if (!notebook) return;
			const hide = notebook.querySelectorAll([
				'.home-notebook__flip-scene',
				'.home-notebook__cover',
				'.home-notebook__cover-front',
				'.home-notebook__cover-back',
				'.home-notebook__title',
				'.home-notebook__volume',
				'.home-notebook__page-block',
				'.home-notebook__page-stack',
				'.home-notebook__spine',
				'.home-notebook__fore-edge',
				'.home-notebook__head-edge',
				'.home-notebook__tail-edge',
				'.home-notebook__spine-band',
				'.home-notebook__book-shadow',
				'.home-notebook__projekter-left'
			].join(','));
			hide.forEach((el) => {
				el.style.setProperty('display', 'none', 'important');
				el.style.setProperty('opacity', '0', 'important');
				el.style.setProperty('visibility', 'hidden', 'important');
			});
			const spread = notebook.querySelector('.home-notebook__spread');
			if (spread) {
				spread.removeAttribute('aria-hidden');
				spread.style.setProperty('left', '0', 'important');
				spread.style.setProperty('top', '0', 'important');
				spread.style.setProperty('width', '100vw', 'important');
				spread.style.setProperty('height', '100vh', 'important');
				spread.style.setProperty('transform', 'none', 'important');
				spread.style.setProperty('opacity', '1', 'important');
				spread.style.setProperty('visibility', 'visible', 'important');
				spread.style.setProperty('overflow', 'hidden', 'important');
				spread.style.setProperty('pointer-events', 'auto', 'important');
				spread.style.setProperty('z-index', '8', 'important');
			}
			const full = notebook.querySelector('.home-notebook__projekter-full');
			if (full) {
				full.removeAttribute('tabindex');
				full.style.setProperty('left', '0', 'important');
				full.style.setProperty('top', '0', 'important');
				full.style.setProperty('width', '100vw', 'important');
				full.style.setProperty('height', '100vh', 'important');
				full.style.setProperty('transform', 'none', 'important');
				full.style.setProperty('opacity', '1', 'important');
				full.style.setProperty('visibility', 'visible', 'important');
				full.style.setProperty('pointer-events', 'auto', 'important');
				full.style.setProperty('z-index', '8', 'important');
			}
		}

		function startProjectsTransition(targetHref) {
			// Avoid re-entry.
			if (body.classList.contains('home-opening-projects') || body.classList.contains('home-shift-projects')) return;

			const { rightFrame, leftFrame } = ensureTransitionNotebook();

			// Prep iframes (no flash).
			[rightFrame, leftFrame].filter(Boolean).forEach((fr) => {
				if (!fr) return;
				if (!prepOneFrame(fr)) fr.addEventListener('load', () => prepOneFrame(fr), { once: true });
			});

			// Reset later-phase classes.
			body.classList.remove('home-zoom-projects');
			body.classList.remove('home-opened-projects');
			body.classList.remove('home-opening-projects');
			body.classList.remove('home-opening-layout');
			body.classList.remove('home-opening-center');
			body.classList.remove('home-reveal-projects');
			body.classList.remove('home-cover-open-half');

			// Menuen er kun til at skifte side. Luk den, så den ikke følger med bogen.
			body.classList.remove('nav-open');
			try {
				const btn = document.querySelector('.nav-toggle');
				if (btn) {
					btn.setAttribute('aria-expanded', 'false');
					btn.setAttribute('aria-label', 'Åbn menu');
				}
			} catch (_) {}

			// Phase 0: shift the closed book right so the spine sits at screen middle.
			body.classList.add('home-shift-projects');
			body.classList.add('home-reveal-projects');
			const title = document.querySelector('main.home-notebook .home-notebook__title');
			const titleImg = document.querySelector('main.home-notebook .home-notebook__title-img');

			let flipMs = 5200;
			let openMs = 3200;
			let settleMs = 140;
			let desktopFine = false;
			let computerOpen = false;
			try {
				desktopFine = !!(
					window.matchMedia &&
					window.matchMedia('(hover: hover)').matches &&
					window.matchMedia('(pointer: fine)').matches &&
					(mskViewportSize().w || 0) >= 1025
				);
				/* Tablet: samme åbning som computer. Telefon beholder den korte åbning. */
				const phoneOpen =
					(window.matchMedia && window.matchMedia('(max-width: 640px)').matches) ||
					document.documentElement.classList.contains('phone-portrait-zoom-stable') ||
					(window.matchMedia && window.matchMedia('(max-height: 520px) and (orientation: landscape) and (pointer: coarse)').matches);
				const tabletOpen = !phoneOpen && !!(
					window.matchMedia &&
					(
						window.matchMedia('(min-width: 641px) and (pointer: coarse) and (min-height: 521px)').matches ||
						window.matchMedia('(min-width: 641px) and (min-height: 521px) and (hover: none)').matches
					)
				);
				computerOpen = desktopFine || tabletOpen;
				/* Computer holder titlen på læderet via inline-stil. På tablet lader vi CSS styre den,
				   så Safari kan vende siden i ét 3D-lag i stedet for at blinke. */
				if (desktopFine) {
					[title, titleImg].forEach((el) => {
						if (!el) return;
						el.style.setProperty('opacity', '1', 'important');
						el.style.setProperty('visibility', 'visible', 'important');
						el.style.setProperty('animation', 'none', 'important');
					});
					if (titleImg) {
						titleImg.style.setProperty('mix-blend-mode', 'normal', 'important');
						titleImg.style.setProperty('display', 'block', 'important');
					}
				}
				flipMs = getPageFlipMs(5200);
				if (computerOpen) {
					const rawHome = (getComputedStyle(body).getPropertyValue('--homeCoverFlipMs') || '').trim();
					const nHome = parseFloat(rawHome);
					if (Number.isFinite(nHome) && nHome > 0) {
						flipMs = /ms$/i.test(rawHome) ? nHome : nHome * 1000;
					} else {
						flipMs = 3400;
					}
					openMs = flipMs;
					settleMs = 0;
				}
			} catch (_) {}

			if (!computerOpen) {
				flipMs = 700;
				openMs = 700;
				settleMs = 60;
			}
			const portraitTabletOpen = computerOpen && !desktopFine && !!(
				window.matchMedia &&
				window.matchMedia('(orientation: portrait)').matches &&
				window.matchMedia('(min-height: 700px)').matches
			);
			/* Portræt: bogen vender der, hvor den står. Ingen udtrækning til en smal halv side. */
			const SHIFT_MS = computerOpen ? (portraitTabletOpen ? 0 : 900) : 0;

			const goToProjects = () => {
				if (computerOpen) {
					body.classList.add('home-opened-projects');
					body.classList.add('home-projects-live');
					body.classList.remove('home-opening-center');
					body.classList.remove('home-opening-projects');
					body.classList.remove('home-opening-layout');
					body.classList.remove('home-shift-projects');
					flattenOpenedProjectsCover();
					body.style.removeProperty('--precenterShiftX');
					window.setTimeout(() => {
						window.location.replace(targetHref);
					}, 40);
					return;
				}
				try {
					sessionStorage.setItem('mskHomeOpenToProjects', '1');
				} catch (_) {}
				window.location.href = targetHref;
			};

			if (computerOpen) {
				try {
					['projects.html', 'styles.css?v=home-open-title-visible-20260922', 'script.js?v=home-open-title-visible-20260922'].forEach((href) => {
						if (document.querySelector(`link[rel="prefetch"][href="${href}"]`)) return;
						const link = document.createElement('link');
						link.rel = 'prefetch';
						link.href = href;
						document.head.appendChild(link);
					});
				} catch (_) {}
			}

			// Phase 1: open from the center seam.
			window.setTimeout(() => {
				body.style.setProperty('--precenterShiftX', `0px`);
				body.classList.add('home-opening-layout');
				requestAnimationFrame(() => {
					body.classList.add('home-opening-projects');
					body.classList.remove('home-opening-layout');
					if (computerOpen) {
						const cover = document.querySelector('.home-notebook__cover');
						let gone = false;
						const nav = () => {
							if (gone) return;
							gone = true;
							goToProjects();
						};
						const onAnimEnd = (ev) => {
							const name = ev && ev.animationName;
							if (name && name !== 'homeCoverOpen' && name !== 'homeCoverOpenScene') return;
							nav();
						};
						if (cover) {
							cover.addEventListener('animationend', onAnimEnd);
							cover.addEventListener('webkitAnimationEnd', onAnimEnd);
						}
						window.setTimeout(nav, flipMs + 80);
						return;
					}
				});
			}, SHIFT_MS);

			if (computerOpen) return;

			// Phase 2: once the flip is finished, settle the open spread.
			window.setTimeout(() => {
				body.classList.add('home-opened-projects');
				body.classList.remove('home-opening-center');
				body.classList.remove('home-shift-projects');
				body.style.removeProperty('--precenterShiftX');
			}, SHIFT_MS + openMs);

			// Navigate only after the open animation has completed.
			window.setTimeout(() => {
				goToProjects();
			}, SHIFT_MS + openMs + settleMs);
		}

		// Delegate clicks so dynamically created edge-nav links also work.
		document.addEventListener('click', (e) => {
			const a = e.target && e.target.closest ? e.target.closest('a') : null;
			if (!a) return;
			const hrefAttr = (a.getAttribute('href') || '').trim();
			if (hrefAttr !== 'projects.html') return;

			// Let the custom "Om mig -> Projekter" left-page flip handle this.
			try {
				const path = (window.location.pathname || '').toLowerCase();
				if (path.endsWith('/about.html') || path.endsWith('about.html')) return;
			} catch {}

			// Notebook transition only from home; project/case pages use normal navigation.
			try {
				if (!mskIsHomeIndexPage()) return;
			} catch {}

			// If already on projects, allow default.
			if (
				(window.location.pathname || '').toLowerCase().endsWith('/projects.html') ||
				document.body.classList.contains('home-projects-live')
			) return;

			// Allow normal browser behaviors (new tab, etc.)
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			startProjectsTransition(a.href);
		}, true);

		// If we're on the frontpage, prep the preview immediately.
		if (body.classList.contains('home-notebook-page')) {
			const { rightFrame, leftFrame } = ensureTransitionNotebook();
			[rightFrame, leftFrame].filter(Boolean).forEach((fr) => {
				if (!fr) return;
				if (!prepOneFrame(fr)) fr.addEventListener('load', () => prepOneFrame(fr), { once: true });
			});
		}

		window.addEventListener('popstate', () => {
			if (!document.body.classList.contains('home-projects-live')) return;
			window.location.reload();
		});
	})();

	/**
	 * Projekter mindmap: fuld genoptegning (ringe, linjer) kun når layout-viewport ændrer sig (innerWidth/innerHeight).
	 * Ren browser-/DevTools-zoom uden layout-ændring udløser ofte visualViewport.resize med nye getBoundingClientRect()-værdier → ovale/cirkler “hopper” i form (preserveAspectRatio none).
	 */
	let mskProjectsMindmapLastLayoutIw = -1;
	let mskProjectsMindmapLastLayoutIh = -1;
	/** Pixel-drift der ignoreres (Safari kan flappe 1–2px i innerHeight når UI vises/skjules). */
	const MSK_PROJECTS_MINDMAP_LAYOUT_EPS_PX = 4;
	let mskProjectsMindmapRefreshDebounce = null;
	function mskProjectsMindmapLayoutResizeMeaningful(commit) {
		try {
			const doCommit = commit !== false;
			const { w: iw, h: ih } = mskProjectsLayoutViewportBox();
			if (mskProjectsMindmapLastLayoutIw < 0) {
				if (doCommit) {
					mskProjectsMindmapLastLayoutIw = iw;
					mskProjectsMindmapLastLayoutIh = ih;
				}
				return true;
			}
			let eps = MSK_PROJECTS_MINDMAP_LAYOUT_EPS_PX;
			try {
				if (
					document.documentElement.classList.contains('msk-projects-mindmap-painted') &&
					(document.documentElement.classList.contains('msk-projects-ipad-landscape') ||
						mskIsProjectsTabletLandscapeViewport())
				) {
					/* iPad landskab: ignorér Safari/DevTools innerHeight-flap — ellers hopper stregerne. */
					eps = 80;
				}
			} catch (_) {}
			if (
				Math.abs(iw - mskProjectsMindmapLastLayoutIw) >= eps ||
				Math.abs(ih - mskProjectsMindmapLastLayoutIh) >= eps
			) {
				if (doCommit) {
					mskProjectsMindmapLastLayoutIw = iw;
					mskProjectsMindmapLastLayoutIh = ih;
				}
				return true;
			}
			return false;
		} catch (_) {
			return true;
		}
	}

	function mskProjectsIpadLsTwisterLooksPlaced() {
		try {
			const tw = document.querySelector(
				'.brainstorm-container a.project-node[href*="twister"]'
			);
			const tr = tw && tw.getBoundingClientRect();
			return !!(tr && tr.width > 20 && tr.top > 80 && tr.left > 40);
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsSpokesDrawn() {
		try {
			const svg = document.querySelector('.connecting-lines');
			if (!svg) return false;
			return svg.querySelectorAll('image.dynamic-mindmap-line').length >= 6;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsFramesDrawn() {
		try {
			const svg = document.querySelector('.connecting-lines');
			const nodes = document.querySelectorAll('.brainstorm-container a.project-node, .brainstorm-container .project-node');
			if (!svg || !nodes.length) return false;
			return svg.querySelectorAll('image.hand-drawn-frame').length >= nodes.length;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsTitleImagesReady() {
		try {
			const imgs = document.querySelectorAll(
				'.brainstorm-container a.project-node .project-node__title-img'
			);
			if (!imgs.length) return false;
			for (const img of imgs) {
				if (!img.complete || (img.naturalWidth || 0) < 2) return false;
			}
			return true;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsReadyToReveal() {
		try {
			if (!document.documentElement.classList.contains('msk-projects-ipad-landscape')) {
				return true;
			}
			if (!mskProjectsIpadLsSpokesDrawn()) return false;
			if (!mskProjectsIpadLsFramesDrawn()) return false;
			if (!mskProjectsIpadLsTwisterLooksPlaced()) return false;
			if (!mskProjectsIpadLsTitleImagesReady()) return false;
			return true;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsKeepDrawnSpokes() {
		try {
			if (window.__mskProjectsBypassSpokeFreeze) return false;
			try {
				const iwNow = window.innerWidth || 0;
				const ihNow = window.innerHeight || 0;
				if (ihNow > iwNow + 16) return false;
			} catch (_) {}
			if (!document.documentElement.classList.contains('msk-projects-ipad-landscape')) {
				return false;
			}
			if (!mskProjectsIpadLsSpokesDrawn()) return false;
			if (!mskProjectsIpadLsFramesDrawn()) return false;
			const { w: iw, h: ih } = mskProjectsLayoutViewportBox();
			if (mskProjectsMindmapLastLayoutIw < 0) return true;
			if (
				Math.abs(iw - mskProjectsMindmapLastLayoutIw) >= 80 ||
				Math.abs(ih - mskProjectsMindmapLastLayoutIh) >= 80
			) {
				return false;
			}
			return true;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsMindmapSpokeIsLocked(line) {
		try {
			// Respektér lås også under BypassSpokeFreeze — ellers “rykker” Byens/Brainfarts
			// ved hver mellemliggende redraw mens layout settler efter rotation.
			return !!(line && line.dataset && line.dataset.mskIpadLsSpokeLocked === '1');
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsLockMindmapSpoke(line) {
		try {
			// Altid lås efter én sync — forsinkede re-syncs får stregerne til at “rykke” synligt.
			if (line) line.dataset.mskIpadLsSpokeLocked = '1';
		} catch (_) {}
	}

	function mskProjectsIpadLsClearLeftSpokeLocks() {
		try {
			const svg = document.querySelector('.connecting-lines');
			if (!svg) return;
			svg.querySelectorAll('.byens-brain-line, .brainfarts-brain-line').forEach((line) => {
				try {
					delete line.dataset.mskIpadLsSpokeLocked;
				} catch (_) {}
			});
		} catch (_) {}
	}

	/** Portræt→landskab: låse ryddes allerede FØR rebuild — ikke efter (det hoppede stregerne). */
	function mskProjectsIpadLsResyncByensBrainfartsAfterOrient() {
		/* no-op: ClearLeftSpokeLocks kører før __mskProjectsRelayout */
	}
	try {
		window.mskProjectsIpadLsClearLeftSpokeLocks = mskProjectsIpadLsClearLeftSpokeLocks;
		window.mskProjectsIpadLsResyncByensBrainfartsAfterOrient = mskProjectsIpadLsResyncByensBrainfartsAfterOrient;
	} catch (_) {}

	function mskProjectsIpadLsDocIsLandscape() {
		try {
			return document.documentElement.classList.contains('msk-projects-ipad-landscape');
		} catch (_) {
			return false;
		}
	}

	function mskProjectsIpadLsMindmapIsFrozen() {
		return mskProjectsIpadLsKeepDrawnSpokes();
	}

	try {
		window.mskProjectsIpadLsReadyToReveal = mskProjectsIpadLsReadyToReveal;
	} catch (_) {}

	function mskProjectsMindmapNeedsGraphicRebuild() {
		try {
			if (mskProjectsIpadLsMindmapIsFrozen()) return false;
			const svg = document.querySelector('.connecting-lines');
			const container = document.querySelector('.brainstorm-container');
			if (!svg || svg.dataset.mskDynamicGraphicsBuilt !== '1') return true;
			if (
				mskIsProjectsTabletLandscapeViewport() &&
				container &&
				container.querySelector('.msk-portrait-ring-overlay')
			) {
				return true;
			}
			const nodes = document.querySelectorAll('.project-node');
			if (!nodes.length) return false;
			if (mskShouldUsePortraitHtmlRings() && container) {
				const rings = container.querySelectorAll(
					'.msk-portrait-ring-overlay.hand-drawn-frame'
				);
				if (rings.length < nodes.length) return true;
				return false;
			}
			const sw = parseFloat(svg.getAttribute('width') || '0') || svg.clientWidth || 0;
			const sh = parseFloat(svg.getAttribute('height') || '0') || svg.clientHeight || 0;
			for (const node of nodes) {
				const href = (node.dataset.nodeHref || node.getAttribute('href') || '').toLowerCase();
				if (!href) continue;
				const frame = svg.querySelector(`.hand-drawn-frame[data-node-href="${href}"]`);
				if (!frame) return true;
				const portraitGridActive =
					!!(
						container &&
						(container.classList.contains('projects-mindmap--portrait') ||
							mskIsProjectsPortraitGridDocumentMode())
					);
				const ipadLandscapeActive =
					!!(mskIsProjectsTabletLandscapeViewport() && container && !portraitGridActive);
				if (
					(portraitGridActive || ipadLandscapeActive) &&
					!mskProjectsMindmapFrameAlignedWithNode(frame, node, svg, container)
				) {
					return true;
				}
				const fw = parseFloat(frame.getAttribute('width') || '0');
				const fh = parseFloat(frame.getAttribute('height') || '0');
				const fx = parseFloat(frame.getAttribute('x') || '0');
				const fy = parseFloat(frame.getAttribute('y') || '0');
				if (fw > 0 && fh > 0 && (fw < 12 || fh < 12)) return true;
				if (fw > 0 && fh > 0 && fx + fw < 6 && fy + fh < 6) return true;
				if (sw > 0 && sh > 0 && fw > 0 && fh > 0) {
					if (fx > sw + 40 || fy > sh + 40 || fx + fw < -40 || fy + fh < -40) return true;
				}
			}
			return false;
		} catch (_) {
			return true;
		}
	}

	function mskIsProjectsPortraitTouchGridMode() {
		try {
			return !!(
				mskIsProjectsPhonePortraitViewport() ||
				mskIsProjectsTabletPortraitViewport() ||
				document.documentElement.classList.contains('msk-projects-phone-portrait') ||
				document.documentElement.classList.contains('msk-projects-ipad-portrait') ||
				mskIsProjectsPortraitGridDocumentMode()
			);
		} catch (_) {
			return false;
		}
	}

	function mskEnsureProjectsPortraitSvgBox() {
		try {
			if (mskProjectsIpadLsKeepDrawnSpokes()) return;
			const container = document.querySelector('.brainstorm-container');
			const svg = document.querySelector('.connecting-lines');
			if (!container || !svg) return;
			const cr = container.getBoundingClientRect();
			const w = Math.round(Math.max(1, container.clientWidth || cr.width || window.innerWidth || 375));
			const h = Math.round(Math.max(1, container.clientHeight || cr.height || window.innerHeight || 667));
			svg.setAttribute('width', String(w));
			svg.setAttribute('height', String(h));
			/* viewBox holder SVG-user units = CSS px efter LS→PT (ellers stub-streger under hjernen). */
			svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
			svg.style.setProperty('width', '100%', 'important');
			svg.style.setProperty('height', '100%', 'important');
			svg.style.setProperty('overflow', 'visible', 'important');
			svg.style.setProperty('visibility', 'visible', 'important');
			svg.style.setProperty('opacity', '1', 'important');
		} catch (_) {}
	}

	function mskProjectsSyncLayoutBeforePaint() {
		try {
			const container = document.querySelector('.brainstorm-container');
			const svg = document.querySelector('.connecting-lines');
			if (container) {
				void container.offsetHeight;
				void container.getBoundingClientRect();
			}
			mskEnsureProjectsPortraitSvgBox();
			if (svg) void svg.getBoundingClientRect();
		} catch (_) {}
	}

	function mskSvgPointFromClientPx(svgEl, clientX, clientY) {
		try {
			if (!svgEl || !svgEl.getBoundingClientRect) {
				return { x: clientX, y: clientY };
			}
			const svgRect = svgEl.getBoundingClientRect();
			const sw = Math.max(svgRect.width, 1e-6);
			const sh = Math.max(svgRect.height, 1e-6);
			const cw = Math.max(svgEl.clientWidth || svgRect.width || 1, 1);
			const ch = Math.max(svgEl.clientHeight || svgRect.height || 1, 1);
			return {
				x: (clientX - svgRect.left) * (cw / sw),
				y: (clientY - svgRect.top) * (ch / sh),
			};
		} catch (_) {
			return { x: clientX, y: clientY };
		}
	}

	function mskSvgCenterFromRect(svgEl, domRect, containerRect) {
		try {
			if (!domRect) return { x: 0, y: 0 };
			if (!svgEl || !svgEl.getBoundingClientRect) {
				return {
					x: domRect.left - containerRect.left + domRect.width / 2,
					y: domRect.top - containerRect.top + domRect.height / 2,
				};
			}
			const cx = domRect.left + domRect.width / 2;
			const cy = domRect.top + domRect.height / 2;
			return mskSvgPointFromClientPx(svgEl, cx, cy);
		} catch (_) {
			return {
				x: domRect.left - containerRect.left + domRect.width / 2,
				y: domRect.top - containerRect.top + domRect.height / 2,
			};
		}
	}

	function mskProjectsMindmapNodeCenterSvg(node, svg, container, containerRect) {
		try {
			const portraitGrid =
				!!(
					container &&
					(container.classList.contains('projects-mindmap--portrait') ||
						mskIsProjectsPortraitGridDocumentMode())
				);
			if (portraitGrid) {
				let gx = parseFloat(node.dataset.mskGridCx || '');
				let gy = parseFloat(node.dataset.mskGridCy || '');
				if (!Number.isFinite(gx)) gx = parseFloat(node.style.left);
				if (!Number.isFinite(gy)) gy = parseFloat(node.style.top);
				if (Number.isFinite(gx) && Number.isFinite(gy)) {
					const cr = container.getBoundingClientRect();
					/*
					 * Phone-PT ref-canvas: gx/gy er design-px i 430×932.
					 * cr er scaled AABB — map proportionelt (ellers Safari-streger skævt).
					 */
					const ptRef = document.documentElement.classList.contains(
						'msk-projects-phone-pt-ref-canvas'
					);
					if (ptRef && cr.width > 40 && cr.height > 40) {
						const pt = mskPhonePtDesignToClient(gx, gy, cr);
						return mskSvgPointFromClientPx(svg, pt.x, pt.y);
					}
					return mskSvgPointFromClientPx(svg, cr.left + gx, cr.top + gy);
				}
			}
			const ipadLs =
				!!(
					mskIsProjectsTabletLandscapeViewport() &&
					container &&
					!container.classList.contains('projects-mindmap--portrait')
				);
			const phoneEllipse =
				!!mskIsProjectsPhoneLandscapeViewport() || !!mskIsProjectsShortLandscapeViewport();
			const href = ((node.getAttribute('href') || node.dataset.nodeHref || '') + '').toLowerCase();
			/*
			 * Twister + phone LS: oval på nodens layout-centrum — ikke title efter translateY
			 * (ellers følger cirklen med, når BRAINFARTS/trekant rykkes op).
			 */
			const titleImg =
				ipadLs && !href.includes('twister')
					? node.querySelector('.project-node__title-img')
					: null;
			const titleEl =
				phoneEllipse || href.includes('twister')
					? null
					: node.querySelector('.project-node__title');
			const anchorRect = titleImg
				? titleImg.getBoundingClientRect()
				: titleEl
					? titleEl.getBoundingClientRect()
					: node.getBoundingClientRect();
			return mskSvgCenterFromRect(svg, anchorRect, containerRect);
		} catch (_) {
			return { x: 0, y: 0 };
		}
	}

	function mskProjectsMindmapFrameAlignedWithNode(frame, node, svg, container) {
		try {
			if (!frame || !node || !svg || !container) return true;
			const fx = parseFloat(frame.getAttribute('x') || '0');
			const fy = parseFloat(frame.getAttribute('y') || '0');
			const fw = parseFloat(frame.getAttribute('width') || '0');
			const fh = parseFloat(frame.getAttribute('height') || '0');
			if (!(fw > 0 && fh > 0)) return false;
			const fcx = fx + fw / 2;
			const fcy = fy + fh / 2;
			const nc = mskProjectsMindmapNodeCenterSvg(node, svg, container, container.getBoundingClientRect());
			const dx = fcx - nc.x;
			const dy = fcy - nc.y;
			const maxDist = Math.max(96, Math.min(fw, fh) * 0.52);
			return Math.sqrt(dx * dx + dy * dy) <= maxDist;
		} catch (_) {
			return true;
		}
	}

	function mskProjectsMindmapIpadLandscapeFramesReady() {
		try {
			if (!mskIsProjectsTabletLandscapeViewport()) return true;
			const container = document.querySelector('.brainstorm-container');
			if (!container || container.classList.contains('projects-mindmap--portrait')) return true;
			const svg = document.querySelector('.connecting-lines');
			if (!svg || !container) return false;
			const nodes = document.querySelectorAll('.project-node');
			if (!nodes.length) return false;
			for (const node of nodes) {
				const href = (node.dataset.nodeHref || node.getAttribute('href') || '').toLowerCase();
				if (!href) continue;
				const frame = svg.querySelector(`.hand-drawn-frame[data-node-href="${href}"]`);
				if (!frame) return false;
				if (!mskProjectsMindmapFrameAlignedWithNode(frame, node, svg, container)) return false;
			}
			return true;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsMindmapShouldRedrawGraphics(force) {
		if (mskProjectsIpadLsMindmapIsFrozen()) return false;
		if (force) return true;
		if (mskProjectsMindmapLayoutResizeMeaningful()) return true;
		return mskProjectsMindmapNeedsGraphicRebuild();
	}

	function mskShouldUsePortraitHtmlRings() {
		try {
			const container = document.querySelector('.brainstorm-container');
			return !!(
				mskIsProjectsPortraitGridDocumentMode() ||
				(container && container.classList.contains('projects-mindmap--portrait'))
			);
		} catch (_) {
			return false;
		}
	}

	function mskClearPortraitHtmlRings(container, svg) {
		try {
			if (container) {
				container
					.querySelectorAll('.msk-portrait-ring-overlay')
					.forEach((el) => el.remove());
			}
			if (svg) {
				svg
					.querySelectorAll(
						'.hand-drawn-frame, .frame-fill, .brainfarts-overlay, .brainfarts-construction-line, .brainfarts-ipad-construction-wrap, .brainfarts-ipad-construction-sign'
					)
					.forEach((el) => {
						if (el.classList.contains('mobile-mindmap-line')) return;
						el.remove();
					});
			}
		} catch (_) {}
	}

	function mskPortraitRingNavigate(e, href, targetHref) {
		if (
			e.type === 'click' &&
			(e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
		) {
			return;
		}
		try {
			e.preventDefault();
		} catch (_) {}
		try {
			e.stopPropagation();
		} catch (_) {}
		if (href.includes('brainfarts')) return;
		if (targetHref) window.location.href = targetHref;
	}

	function mskAppendPortraitHtmlRing(container, node, spec) {
		const href = (node.getAttribute('href') || '').toLowerCase();
		const targetHref = (node.getAttribute('href') || '').trim();
		let cx = parseFloat(node.dataset.mskGridCx || '');
		let cy = parseFloat(node.dataset.mskGridCy || '');
		if (!Number.isFinite(cx)) cx = parseFloat(node.style.left);
		if (!Number.isFinite(cy)) cy = parseFloat(node.style.top);
		if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;

		const dx = spec.dx || 0;
		const dy = spec.dy || 0;
		const img = document.createElement('img');
		img.className =
			'msk-portrait-ring-overlay hand-drawn-frame ' + (spec.cls || '').trim();
		img.src = spec.src;
		img.alt = '';
		img.decoding = 'async';
		img.draggable = false;
		img.dataset.nodeHref = href;
		img.dataset.nodeIndex = node.dataset.nodeIndex || '';

		const rot = spec.rotate ? ` rotate(${spec.rotate}deg)` : '';
		const flipX = spec.flipX ? ' scaleX(-1)' : '';
		img.style.cssText = [
			'position:absolute',
			`left:${cx + dx}px`,
			`top:${cy + dy}px`,
			`width:${spec.w}px`,
			`height:${spec.h}px`,
			`transform:translate(-50%,-50%)${rot}${flipX}`,
			'transform-origin:center center',
			'pointer-events:auto',
			href.includes('brainfarts') ? 'cursor:not-allowed' : 'cursor:pointer',
			'z-index:24',
			'opacity:0.88',
			'display:block',
			'visibility:visible',
			'object-fit:fill',
			'image-rendering:crisp-edges',
		].join(';');

		img.addEventListener(
			'click',
			(e) => {
				mskPortraitRingNavigate(e, href, targetHref);
			},
			true
		);

		container.appendChild(img);
		return img;
	}

	function mskAppendPortraitRingFromIpadLockSpec(container, node, href, shrink, prs, ringBoost) {
		const lock = mskGetProjectsIpadPortraitLock();
		if (!lock || !lock.rings) return false;
		let key = null;
		if (href.includes('repop')) key = 'repop';
		else if (href.includes('naturli')) key = 'naturli';
		else if (href.includes('durex')) key = 'durex';
		else if (href.includes('unge-mod-uv')) key = 'ungeModUv';
		else if (href.includes('twister')) key = 'twister';
		else if (href.includes('kobajer')) key = 'kobajer';
		else if (href.includes('brainfarts')) key = 'brainfarts';
		else if (href.includes('byens-landhandel')) key = 'byens';
		const spec = key && lock.rings[key];
		if (!spec) return false;
		const boost = ringBoost && ringBoost > 0 ? ringBoost : 1;
		let w;
		let h;
		let dx;
		let dy;
		if (key === 'kobajer') {
			w = spec.wBase;
			h = spec.hBase;
			[w, h] = shrink(w * prs(1), h * prs(1));
			const wExtra = w * (spec.rightWMul - 1);
			w *= spec.rightWMul;
			dx = prs(spec.dxBase) - wExtra * 0.5 + prs(spec.dxNudge);
			dy = prs(spec.dy);
		} else {
			w = spec.w;
			h = spec.h;
			[w, h] = shrink(w * prs(1), h * prs(1));
			dx = prs(spec.dx || 0);
			dy = prs(spec.dy || 0);
		}
		w = Math.round(w * boost);
		h = Math.round(h * boost);
		dx = Math.round(dx * boost);
		dy = Math.round(dy * boost);
		const phonePortraitRing =
			!!(
				mskIsProjectsPhonePortraitViewport() ||
				document.documentElement.classList.contains('msk-projects-phone-portrait')
			) &&
			!mskIsProjectsTabletPortraitViewport() &&
			!document.documentElement.classList.contains('msk-projects-ipad-portrait');
		let rotate = spec.rotate;
		let flipX = !!spec.flipX;
		/*
		 * Telefon: ringe lidt større end labels — ikke så store at ovalerne dominerer (p334).
		 */
		if (phonePortraitRing) {
			/* Twister + Købajer: kraftig spejlvending (spids/hale ind mod hjernen). */
			if (key === 'twister' || key === 'kobajer') flipX = true;
			if (key === 'repop') {
				/*
				 * Højde er god (p345). Bredde skal omslutte titel+Kravling i siderne (p346).
				 * Mål tekst; behold h tæt, giv mere padX.
				 */
				const fallW = Math.round(w * 1.72);
				const fallH = Math.round(h * 1.88);
				w = fallW;
				h = fallH;
				if (node && node.getBoundingClientRect) {
					try {
						let minL = Infinity;
						let minT = Infinity;
						let maxR = -Infinity;
						let maxB = -Infinity;
						const parts = [
							node.querySelector('.project-node__title--image'),
							node.querySelector('.project-node__title-img--repop'),
							node.querySelector('.kravling-nomineret-badge--inline'),
						];
						for (let pi = 0; pi < parts.length; pi++) {
							const el = parts[pi];
							if (!el || !el.getBoundingClientRect) continue;
							const r = el.getBoundingClientRect();
							if (!r.width && !r.height) continue;
							minL = Math.min(minL, r.left);
							minT = Math.min(minT, r.top);
							maxR = Math.max(maxR, r.right);
							maxB = Math.max(maxB, r.bottom);
						}
						if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
							let contentW = maxR - minL;
							let contentH = maxB - minT;
							try {
								if (document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')) {
									const loc = mskPhonePtClientSizeToLocal(contentW, contentH);
									contentW = loc.w;
									contentH = loc.h;
								}
							} catch (_) {}
							/* Mere luft i siderne — højde uændret ift. p345-fit */
							const padX = Math.max(16, Math.round(contentW * 0.16));
							const padY = Math.max(12, Math.round(contentH * 0.11));
							w = Math.round(contentW + padX * 2);
							h = Math.round(contentH + padY * 2);
						}
					} catch (_) {}
				}
				/* Ekstra bredde uden at løfte højden (p350 — en myg mere) */
				w = Math.round(w * 1.58);
			} else if (key === 'naturli') {
				/* Lidt bredere oval (p416) — højde uændret */
				w = Math.round(w * 1.28);
			} else if (key === 'durex') {
				/* Smallere vandret end lock-baseline (p400) */
				w = Math.round(w * 0.92);
				h = Math.round(h * 1.0);
			} else if (key === 'twister') {
				/* Oval matcher D&AD-størrelse (p365) */
				w = Math.round(w * 1.32);
				h = Math.round(h * 1.16);
			} else if (key === 'ungeModUv') {
				/*
				 * Titel-fit + en myg mere bredde end p395 (p396).
				 */
				const iw = MSK_PHONE_PT_REF_W;
				let fitW = Math.round(iw * 0.54);
				let fitH = Math.round(iw * 0.19);
				if (node && node.getBoundingClientRect) {
					try {
						let minL = Infinity;
						let minT = Infinity;
						let maxR = -Infinity;
						let maxB = -Infinity;
						const parts = [
							node.querySelector('.project-node__title-img--unge-mod-uv'),
							node.querySelector('.project-node__title--image'),
						];
						for (let pi = 0; pi < parts.length; pi++) {
							const el = parts[pi];
							if (!el || !el.getBoundingClientRect) continue;
							const r = el.getBoundingClientRect();
							if (!r.width && !r.height) continue;
							minL = Math.min(minL, r.left);
							minT = Math.min(minT, r.top);
							maxR = Math.max(maxR, r.right);
							maxB = Math.max(maxB, r.bottom);
						}
						if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
							let contentW = maxR - minL;
							let contentH = maxB - minT;
							try {
								if (document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')) {
									const loc = mskPhonePtClientSizeToLocal(contentW, contentH);
									contentW = loc.w;
									contentH = loc.h;
								}
							} catch (_) {}
							const padX = Math.max(22, Math.round(contentW * 0.44));
							const padY = Math.max(8, Math.round(contentH * 0.4));
							fitW = Math.round(contentW + padX * 2);
							fitH = Math.round(contentH + padY * 2);
						}
					} catch (_) {}
				}
				/* p820: Unge-cirkel midt mellem p818/p819 (1.15; cap 0.72) */
				const maxRingW = Math.round(iw * 0.72);
				if (fitW > maxRingW) {
					const s = maxRingW / fitW;
					fitW = maxRingW;
					fitH = Math.round(fitH * s);
				}
				w = Math.round(fitW * 1.15);
				h = Math.max(Math.round(iw * 0.17), Math.min(fitH, Math.round(fitW * 0.41)));
				dy = Math.round(dy - 4);
			} else if (key === 'kobajer') {
				/* Bred oval (p749) + lidt til venstre / mindre højre-udvidelse (p750) */
				const iw = MSK_PHONE_PT_REF_W;
				w = Math.round(iw * 0.70);
				h = Math.round(iw * 0.42);
				dy = Math.round(dy + 24);
				const growRight = Math.round(w * 0.02);
				w += growRight;
				dx = Math.round(dx + growRight * 0.5 - 12);
			} else if (key === 'brainfarts') {
				/* p822: oval lidt større så titel/trekant får plads */
				w = Math.round(w * 1.38);
				h = Math.round(h * 1.34);
			} else if (key === 'byens') {
				/*
				 * Vandret oval omkring titel — lidt bredere (p413).
				 * p835: oval lidt større så titel 2.15 får plads.
				 */
				const iw = MSK_PHONE_PT_REF_W;
				const maxRingW = Math.round(iw * 0.96);
				if (node && node.getBoundingClientRect) {
					try {
						let minL = Infinity;
						let minT = Infinity;
						let maxR = -Infinity;
						let maxB = -Infinity;
						const parts = [
							node.querySelector('.project-node__title--image'),
							node.querySelector('.project-node__title-img--byens'),
							node.querySelector('.project-node__title'),
						];
						for (let pi = 0; pi < parts.length; pi++) {
							const el = parts[pi];
							if (!el || !el.getBoundingClientRect) continue;
							const r = el.getBoundingClientRect();
							if (!r.width && !r.height) continue;
							minL = Math.min(minL, r.left);
							minT = Math.min(minT, r.top);
							maxR = Math.max(maxR, r.right);
							maxB = Math.max(maxB, r.bottom);
						}
						if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
							let contentW = maxR - minL;
							let contentH = Math.max(1, maxB - minT);
							try {
								if (document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')) {
									const loc = mskPhonePtClientSizeToLocal(contentW, contentH);
									contentW = loc.w;
									contentH = loc.h;
								}
							} catch (_) {}
							const padX = Math.max(38, Math.round(contentW * 0.48));
							const padY = Math.max(8, Math.round(contentH * 0.12));
							w = Math.round(contentW + padX * 2);
							/* Flad oval — højde følger tekst, ikke en høj cirkel */
							h = Math.round(Math.max(contentH + padY * 2, w * 0.32));
							h = Math.min(h, Math.round(w * 0.40));
						} else {
							w = Math.round(Math.min(maxRingW, w * 0.96));
							h = Math.round(w * 0.36);
						}
					} catch (_) {
						w = Math.round(Math.min(maxRingW, w * 0.96));
						h = Math.round(w * 0.36);
					}
				} else {
					w = Math.round(Math.min(maxRingW, w * 0.96));
					h = Math.round(w * 0.36);
				}
				if (w > maxRingW) {
					const s = maxRingW / w;
					w = maxRingW;
					h = Math.round(h * s);
				}
			}
		}
		/* Kun krymp hvis ring ville gå langt uden for skærmen — ikke Repop/Byens/Twister/Købajer/Unge/Durex/Naturli */
		if (
			phonePortraitRing &&
			key !== 'repop' &&
			key !== 'byens' &&
			key !== 'twister' &&
			key !== 'kobajer' &&
			key !== 'ungeModUv' &&
			key !== 'durex' &&
			key !== 'naturli' &&
			node &&
			node.getBoundingClientRect
		) {
			try {
				const iw = MSK_PHONE_PT_REF_W;
				const inset = Math.max(2, Math.round(iw * 0.008));
				const nr = node.getBoundingClientRect();
				const cx = nr.left + nr.width * 0.5 + (dx || 0);
				const allowW = Math.max(48, Math.min(cx - inset, iw - inset - cx) * 2);
				if (w > allowW * 1.35 && allowW > 40) {
					const s = (allowW * 1.22) / w;
					w = Math.round(w * s);
					h = Math.round(h * s);
					dx = Math.round(dx * s);
					dy = Math.round(dy * s);
				}
			} catch (_) {}
		}
		mskAppendPortraitHtmlRing(container, node, {
			src: spec.src,
			w,
			h,
			dx,
			dy,
			rotate,
			flipX,
			cls: spec.cls,
		});
		return true;
	}

	function mskTryAppendIpadLockedPortraitRing(container, node, href, shrink, prs) {
		if (!mskUseProjectsIpadPortraitLock()) return false;
		return mskAppendPortraitRingFromIpadLockSpec(container, node, href, shrink, prs, 1);
	}

	function mskTryAppendPhonePortraitRingFromIpadLock(container, node, href, shrink, prs) {
		const phone = !!(
			mskIsProjectsPhonePortraitViewport() ||
			document.documentElement.classList.contains('msk-projects-phone-portrait')
		);
		if (
			!phone ||
			mskIsProjectsTabletPortraitViewport() ||
			document.documentElement.classList.contains('msk-projects-ipad-portrait')
		) {
			return false;
		}
		/* Telefon = iPad-lock × portraitScale; ringe matcher labels (p334) */
		let ringBoost = 1.28;
		try {
			const pf = typeof mskGetPhonePortraitProfileFactors === 'function'
				? mskGetPhonePortraitProfileFactors()
				: null;
			if (pf) {
				if (pf.ringAdj) ringBoost *= pf.ringAdj;
				if (pf.ringFitMul) ringBoost *= pf.ringFitMul;
			}
		} catch (_) {}
		return mskAppendPortraitRingFromIpadLockSpec(container, node, href, shrink, prs, ringBoost);
	}

	function mskCreatePortraitGridRingOverlays() {
		const container = document.querySelector('.brainstorm-container');
		const svg = document.querySelector('.connecting-lines');
		const nodes = document.querySelectorAll('.project-node');
		if (!container || !nodes.length) return;

		mskClearPortraitHtmlRings(container, svg);

		const phone = !!(
			mskIsProjectsPhonePortraitViewport() ||
			document.documentElement.classList.contains('msk-projects-phone-portrait')
		);
		/* p878: undgå små fallback-ringe mens deferred lock loader (LS→PT). */
		if (phone) {
			try {
				mskEnsureProjectsPortraitLockAssetsLoaded();
			} catch (_) {}
			if (
				!mskProjectsPortraitLockRingsReady() &&
				typeof window.__mskLoadProjectsIpadPortraitLockJs === 'function'
			) {
				return;
			}
		}
		const ipadP = !!(
			mskIsProjectsTabletPortraitViewport() ||
			document.documentElement.classList.contains('msk-projects-ipad-portrait')
		);
		const scale = phone ? mskProjectsPortraitReferenceScale() : 1;
		const prs = (n) => n * scale;
		const phoneLockRings = phone && !ipadP;
		const shrink = (w, h) => {
			if (!phone) return [w, h];
			/* iPad-lock ringe på telefon: kun viewport-scale — ikke ekstra 0.72 shrink */
			if (phoneLockRings) return [w, h];
			const m = Math.max(0.72, scale);
			return [w * m, h * m];
		};

		nodes.forEach((node, index) => {
			node.dataset.nodeIndex = String(index);
			const href = (node.getAttribute('href') || '').toLowerCase();
			node.dataset.nodeHref = href;

			if (ipadP && mskTryAppendIpadLockedPortraitRing(container, node, href, shrink, prs)) {
				return;
			}
			if (phone && mskTryAppendPhonePortraitRingFromIpadLock(container, node, href, shrink, prs)) {
				return;
			}

			if (href.includes('repop')) {
				let w = ipadP ? 380 * 0.96 * 1.92 : 380 * 0.8 * 1.04;
				let h = ipadP ? 165 * 0.96 * 1.8 : 165 * 0.8;
				[w, h] = shrink(w * prs(1), h * prs(1));
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/circle around repop by depop.webp',
					w,
					h,
					rotate: 180,
					cls: 'repop-image',
				});
			} else if (href.includes('naturli')) {
				let w = ipadP ? 240 * 1.82 : 240 * 0.9;
				let h = ipadP ? 140 * 1.52 : 140 * 0.9;
				[w, h] = shrink(w * prs(1), h * prs(1));
				const natHWMul = ipadP ? 1.14 : 1.1;
				w *= natHWMul;
				mskAppendPortraitHtmlRing(container, node, {
					src: "assets/cirkel omkring naturli'.webp",
					w,
					h,
					rotate: 180,
					dx: ipadP ? 10 : 6,
					dy: ipadP ? -12 : -8,
					cls: 'naturli-image',
				});
			} else if (href.includes('durex')) {
				let w = 440 * 0.98 * 0.805 * (ipadP ? 1.66 : 1);
				let h = 150 * 0.98 * 0.805 * (ipadP ? 1.84 : 1);
				[w, h] = shrink(w * prs(1), h * prs(1));
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/circle omkring durex x guess who.webp',
					w,
					h,
					dy: ipadP ? 8 : 0,
					cls: 'durex-image',
				});
			} else if (href.includes('unge-mod-uv')) {
				let w = 320 * (ipadP ? 0.94 : 0.84) * (ipadP ? 1.82 : 1);
				let h = 150 * (ipadP ? 0.94 : 0.84) * (ipadP ? 1.52 : 1);
				[w, h] = shrink(w * prs(1), h * prs(1));
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/unge mod uv cirkel.webp',
					w,
					h,
					cls: 'unge-mod-uv-image',
				});
			} else if (href.includes('twister')) {
				let w = 280 * 0.88 * (ipadP ? 2.24 : 1.24);
				let h = 170 * 0.88 * 0.74 * (ipadP ? 1.84 : 1.24);
				[w, h] = shrink(w * prs(1), h * prs(1));
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/cirkel omkring twister.webp',
					w,
					h,
					dy: phone ? 20 : 12,
					cls: 'twister-image',
				});
			} else if (href.includes('kobajer')) {
				let w = 232 * 0.78 * (ipadP ? 2.02 : 1.22);
				let h =
					232 * 0.78 * 0.74 * (ipadP ? 1.48 : 1.16) * (ipadP ? 1.76 : 1.52);
				[w, h] = shrink(w * prs(1), h * prs(1));
				const kobRightWMul = ipadP ? 1.1 : 1.08;
				const wExtra = w * (kobRightWMul - 1);
				w *= kobRightWMul;
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/cirkel købajer.webp',
					w,
					h,
					rotate: 180,
					dx: (ipadP ? -18 : -10) - wExtra * 0.5 + (ipadP ? 14 : 10),
					dy: ipadP ? -64 : -30,
					cls: 'kobajer-image',
				});
			} else if (href.includes('brainfarts')) {
				let w = 240 * 0.78 * (ipadP ? 3.02 : 1);
				let h = 200 * 0.78 * (ipadP ? 1.8 : 1);
				[w, h] = shrink(w * prs(1), h * prs(1));
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/cirkel om brainfarts.webp',
					w,
					h,
					cls: 'brainfarts-image',
				});
			} else if (href.includes('byens-landhandel')) {
				let w = 440 * 0.78 * (ipadP ? 2.55 : 1.22);
				let h = 170 * 0.78 * 0.94 * (ipadP ? 1.5 : 1);
				[w, h] = shrink(w * prs(1), h * prs(1));
				mskAppendPortraitHtmlRing(container, node, {
					src: 'assets/circle omkring byens landhandel.webp',
					w,
					h,
					dy: ipadP ? -14 : 0,
					cls: 'byens-landhandel-image',
				});
			}
		});
	}

	function mskProjectsMindmapPortraitFramesReady() {
		try {
			if (!mskIsProjectsPortraitTouchGridMode()) return true;
			const container = document.querySelector('.brainstorm-container');
			if (!container) return false;
			const nodes = document.querySelectorAll('.project-node');
			if (!nodes.length) return false;
			if (mskShouldUsePortraitHtmlRings()) {
				const rings = container.querySelectorAll(
					'.msk-portrait-ring-overlay.hand-drawn-frame'
				);
				return rings.length >= nodes.length;
			}
			const svg = document.querySelector('.connecting-lines');
			if (!svg || !container) return false;
			for (const node of nodes) {
				const href = (node.dataset.nodeHref || node.getAttribute('href') || '').toLowerCase();
				if (!href) continue;
				const frame = svg.querySelector(`.hand-drawn-frame[data-node-href="${href}"]`);
				if (!frame) return false;
				if (!mskProjectsMindmapFrameAlignedWithNode(frame, node, svg, container)) return false;
			}
			return true;
		} catch (_) {
			return false;
		}
	}

	function mskProjectsMindmapMarkGraphicsBuilt() {
		try {
			const svg = document.querySelector('.connecting-lines');
			if (!svg) return;
			if (!mskProjectsMindmapPortraitFramesReady()) return;
			if (!mskProjectsMindmapIpadLandscapeFramesReady()) return;
			svg.dataset.mskDynamicGraphicsBuilt = '1';
		} catch (_) {}
	}

	function mskProjectsMindmapReveal() {
		try {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			const root = document.documentElement;
			/* Telefon: aldrig force-reveal — kun RevealIfReady (godkendt LS/PT). */
			try {
				if (
					document.body &&
					document.body.classList.contains('projects-page') &&
					(root.classList.contains('msk-projects-phone-orient-pending') ||
						(root.classList.contains('msk-projects-phone-landscape') &&
							!root.classList.contains('msk-projects-phone-ls-ready')))
				) {
					if (!root.classList.contains('msk-projects-phone-orient-pending')) {
						root.classList.add('msk-projects-phone-orient-pending');
					}
					if (typeof mskProjectsPhoneOrientRevealIfReady === 'function') {
						mskProjectsPhoneOrientRevealIfReady(false);
					}
					return;
				}
			} catch (_) {}
			root.classList.remove('msk-mindmap-booting');
			root.classList.add('msk-projects-mindmap-painted');
			root.dataset.mskMindmapRevealed = '1';
			if (container.dataset.mskRevealed === '1') return;
			container.dataset.mskRevealed = '1';
			try {
				mskSyncBrainfartsIpadConstructionSignOpacity();
			} catch (_) {}
		} catch (_) {}
	}

	// Brain animations and connecting lines
	function initBrainAnimations() {
		if (!document.body || !document.body.classList.contains('projects-page')) return;
		mskEnsureProjectsPhonePortraitCanvasMode();
		const isPreview = document.documentElement.classList.contains('transition-preview');
		try {
			const desktopFine =
				!!(
					window.matchMedia &&
					window.matchMedia('(hover: hover)').matches &&
					window.matchMedia('(pointer: fine)').matches
				);
			if (
				desktopFine &&
				!isPreview &&
				document.documentElement.dataset.mskMindmapRevealed !== '1' &&
				document.documentElement.dataset.mskFromHomeOpen !== '1'
			) {
				document.documentElement.classList.add('msk-mindmap-booting');
				document.documentElement.classList.remove('msk-projects-mindmap-painted');
			} else if (
				!isPreview &&
				!document.documentElement.classList.contains('msk-projects-mindmap-painted') &&
				mskIsProjectsTabletLandscapeViewport()
			) {
				document.documentElement.classList.add('msk-mindmap-booting');
			}
		} catch (_) {}
		const brain = document.querySelector('.brain');
		const nodes = document.querySelectorAll('.project-node');
		const pupils = document.querySelectorAll('.pupil');
		const mouth = document.querySelector('.brain-mouth');
		const svg = document.querySelector('.connecting-lines');
		const fartLayer = document.querySelector('.fart-layer');
		
		console.log('Initializing brain animations...');
		console.log('Found nodes:', nodes.length);
		console.log('Node elements:', nodes);
		
		if (!brain || !nodes.length) {
			console.log('Missing brain or nodes. Brain:', brain, 'Nodes count:', nodes.length);
			// When navigating to "projekter", the section may appear after initial load.
			// Retry a few times so the assets/lines (incl. arrows) don't "disappear".
			const tries = Number(document.documentElement.dataset.brainInitTries || '0');
			if (tries < 10) {
				document.documentElement.dataset.brainInitTries = String(tries + 1);
				window.setTimeout(initBrainAnimations, 200);
			} else {
				try {
					mskProjectsMindmapReveal();
				} catch (_) {}
			}
			return;
		}

		function svgCenterFromRect(svgEl, domRect, containerRect) {
			return mskSvgCenterFromRect(svgEl, domRect, containerRect);
		}

		// If we've already bound listeners once, just re-position/redraw.
		if (brain.dataset.animInit === '1') {
			try {
				if (mskProjectsIpadLsMindmapIsFrozen()) {
					if (mskProjectsIpadLsReadyToReveal()) {
						mskProjectsMindmapReveal();
					}
					if (isPreview) {
						try {
							const container = document.querySelector('.brainstorm-container');
							if (container) container.classList.add('preview-ready');
						} catch (_) {}
					}
					return;
				}
				// Refresh pass to ensure custom assets are present after navigation.
				positionNodesPerfectCircle();
				refreshProjectsMindmapStandaloneExtras();
				mskProjectsSyncLayoutBeforePaint();
				const portraitTouch = mskIsProjectsPortraitTouchGridMode();
				if (portraitTouch || mskProjectsMindmapShouldRedrawGraphics(false)) {
					const redrawOpts = { force: true };
					try {
						const svg = document.querySelector('.connecting-lines');
						if (svg) delete svg.dataset.mskDynamicGraphicsBuilt;
					} catch (_) {}
					try {
						mskEnsureDandDPhoneLandscapeInlineBadge();
					} catch (_) {}
					try {
						mskEnsureKobajerPhoneLandscapeInlineBadge();
					} catch (_) {}
					mskPaintProjectsMindmapLinesAndFrames(redrawOpts);
					mskProjectsMindmapMarkGraphicsBuilt();
				}
				positionBrainfartsBuildNote();
				try {
					mskApplyBrainfartsIpadLandscapeConstructionSign();
					mskSyncBrainfartsIpadConstructionSignOpacity();
				} catch (_) {}
				mskProjectsMindmapReveal();
			} catch {}
			if (isPreview) {
				try {
					const container = document.querySelector('.brainstorm-container');
					if (container) container.classList.add('preview-ready');
				} catch {}
			}
			return;
		}

		// After portrait → landscape/wide: fuld reset af alt JS/HTML har sat inline,
		// så ellipse + badges + linjer matcher cold load (ikke kun hjernen).
		function clearProjectsMindmapPortraitInlineStylesForEllipseLayout() {
			const container = document.querySelector('.brainstorm-container');
			try {
				brain.removeAttribute('style');
			} catch {}
			try {
				Array.from(nodes).forEach((node) => {
					try {
						node.removeAttribute('style');
						const title = node.querySelector('.project-node__title');
						if (title) title.removeAttribute('style');
						node.querySelectorAll('.node-label').forEach((el) => el.removeAttribute('style'));
						node
							.querySelectorAll(
								'.dandd-badge--inline, .kravling-nomineret-badge--inline, .kobajer-kravling-2024-badge--inline'
							)
							.forEach((el) => el.remove());
						const bfSign = node.querySelector('.brainfarts-build__sign--inline');
						if (bfSign) bfSign.remove();
					} catch {}
				});
			} catch {}
			if (!container) return;
			try {
				[
					'.repop-kravling-line',
					'.twister-dandd-line',
					'.kobajer-arrow',
					'.dandd-badge',
					'.kravling-nomineret-badge',
					'.kobajer-kravling-2024-badge',
				].forEach((sel) => {
					container.querySelectorAll(sel).forEach((el) => {
						try {
							el.removeAttribute('style');
						} catch {}
					});
				});
			} catch {}
		}

		/** Kun inline D&AD i TWISTER: skjul fritliggende badge + connector (kalde EFTER ensureProjectsMobileInlineBadges). */
		function hideStandaloneDandDForProjectsMindmapPortrait(container) {
			try {
				if (!container || !document.body.classList.contains('projects-page')) return;
				const tw = container.querySelector('a[href*="twister"], .project-node[href*="twister"]');
				const hasTwisterInline = !!(tw && tw.querySelector('.dandd-badge--inline'));
				const portraitGrid = container.classList.contains('projects-mindmap--portrait');
				if (!hasTwisterInline && !portraitGrid) return;
				const badge = container.querySelector('.dandd-badge:not(.dandd-badge--inline)');
				if (badge) badge.style.setProperty('display', 'none', 'important');
				const line = container.querySelector('.twister-dandd-line');
				if (line) line.style.setProperty('display', 'none', 'important');
			} catch (_) {}
		}

		/** Portræt-grid: skjul ellipse-only DOM (pil, D&AD-badge, radiale streger) der skaber overlap på mobil. */
		function mskHideProjectsPortraitEllipseExtras(container) {
			try {
				if (!container) return;
				if (
					!container.classList.contains('projects-mindmap--portrait') &&
					!mskIsProjectsPortraitGridDocumentMode()
				) {
					return;
				}
				try {
					container.classList.add('projects-mindmap--portrait');
				} catch (_) {}
				const hide = (sel) => {
					container.querySelectorAll(sel).forEach((el) => {
						try {
							el.style.setProperty('display', 'none', 'important');
							el.style.setProperty('visibility', 'hidden', 'important');
							el.style.setProperty('opacity', '0', 'important');
						} catch (_) {}
					});
				};
				hide('.twister-dandd-line');
				hide('.repop-kravling-line');
				hide('.kobajer-arrow');
				hide('.dandd-badge:not(.dandd-badge--inline)');
				hide('.brainfarts-build');
				hide('.brainfarts-build__arrow');
				const svg = container.querySelector('.connecting-lines');
				if (svg) {
					svg.querySelectorAll('.brainfarts-brain-line').forEach((el) => {
						try {
							el.remove();
						} catch (_) {}
					});
				}
			} catch (_) {}
		}

		function refreshProjectsMindmapStandaloneExtras() {
			if (mskProjectsIpadLsKeepDrawnSpokes()) return;
			const bc = document.querySelector('.brainstorm-container');
			ensureProjectsMobileInlineBadges();
			if (bc && (bc.classList.contains('projects-mindmap--portrait') || mskIsProjectsPortraitGridDocumentMode())) {
				try {
					bc.classList.add('projects-mindmap--portrait');
				} catch (_) {}
				hideStandaloneDandDForProjectsMindmapPortrait(bc);
				mskHideProjectsPortraitEllipseExtras(bc);
				return;
			}
			createAndPositionDandDLogo();
			createAndPositionTwisterDandDLine();
			createAndPositionRepopKravlingLine();
			createAndPositionKravlingNomineretBadge();
			createAndPositionKobajerArrow();
			hideStandaloneDandDForProjectsMindmapPortrait(bc);
		}

		function applyMindmapLineImgBaseStyles(img) {
			if (!img) return;
			img.style.position = 'absolute';
			img.style.pointerEvents = 'none';
			img.style.zIndex = '12';
			img.style.display = 'block';
			img.style.imageRendering = 'crisp-edges';
			img.style.filter = 'none';
		}

		function applyKobajerArrowBaseStyles(arrow) {
			if (!arrow) return;
			arrow.style.position = 'absolute';
			arrow.style.pointerEvents = 'none';
			arrow.style.zIndex = '20';
			arrow.style.display = 'block';
			arrow.style.imageRendering = 'crisp-edges';
			arrow.style.filter = 'none';
		}

		// Position all project nodes in a perfect circle around the brain.
		// This overrides the hand-tuned % positions in the HTML so everything is evenly spaced.
		function positionNodesPerfectCircle() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			if (mskProjectsIpadLsKeepDrawnSpokes()) return;

			const hadPortraitArtifactsBeforeMode = mskProjectsMindmapHasPortraitGridArtifacts();

			mskEnsureProjectsPhonePortraitCanvasMode();

			const forceIpadLandscapeEllipse = mskApplyProjectsIpadLandscapeDocumentMode();
			const ipadDocEllipse = !!forceIpadLandscapeEllipse;
			let phoneLandscapeEllipse = false;
			try {
				phoneLandscapeEllipse = !!mskIsProjectsPhoneLandscapeViewport();
			} catch (_) {
				phoneLandscapeEllipse = false;
			}
			if ((ipadDocEllipse || phoneLandscapeEllipse) && hadPortraitArtifactsBeforeMode) {
				mskProjectsMindmapClearPortraitGridArtifacts();
			}
			if (ipadDocEllipse || phoneLandscapeEllipse) {
				try {
					container.classList.remove('projects-mindmap--portrait');
				} catch (_) {}
				try {
					mskClearProjectsPortraitPhoneCanvasStyles();
				} catch (_) {}
			}

			const containerRectForLayout = container.getBoundingClientRect();
			const lv = mskProjectsLayoutViewportBox();
			const vis = mskProjectsVisibleViewportPx();
			const iw = vis.w;
			const ih = vis.h;
			let tabletLandscapeLayout = false;
			try {
				tabletLandscapeLayout = !!mskIsProjectsTabletLandscapeViewport();
			} catch (_) {
				tabletLandscapeLayout = false;
			}
			const scrollLockLandscape =
				document.documentElement.classList.contains('msk-projects-ipad-landscape-no-scroll') &&
				tabletLandscapeLayout;
			/*
			 * Fixed fullscreen-container: clientHeight kan følge oppustet dokument (papir min-height)
			 * eller kollapse til 0 når html/body er position:fixed → tom/scrollable side.
			 * iPad landskab: brug altid synlig viewport (inner*), ikke container.clientHeight.
			 */
			let layoutW;
			let layoutH;
			let portraitSketchGridLayout = false;
			try {
				portraitSketchGridLayout = mskIsProjectsPortraitGridDocumentMode();
			} catch (_) {
				portraitSketchGridLayout = false;
			}
			const phonePortraitScrollLock = document.documentElement.classList.contains(
				'msk-projects-phone-portrait-no-scroll'
			);
			if (tabletLandscapeLayout || scrollLockLandscape || ipadDocEllipse) {
				const dim = mskProjectsTabletLandscapeLayoutPx();
				layoutW = dim.w;
				layoutH = dim.h;
			} else if (
				portraitSketchGridLayout ||
				phonePortraitScrollLock ||
				mskIsProjectsPortraitGridDocumentMode()
			) {
				const pv = mskProjectsPortraitGridLayoutPx();
				layoutW = pv.w;
				layoutH = pv.h;
			} else {
				const rawCW = container.clientWidth || containerRectForLayout.width || lv.w;
				let rawCH = container.clientHeight || containerRectForLayout.height || lv.h;
				if (rawCH > ih * 1.35) rawCH = ih;
				layoutW = Math.round(Math.max(1, Math.min(iw, rawCW)));
				layoutH = Math.round(Math.max(1, Math.min(ih, rawCH)));
			}
			/* Phone LS: ALTID layout i 14 Pro Max-rum (932×430) — scale mapper til alle modeller */
			try {
				if (mskIsProjectsPhoneLandscapeViewport()) {
					layoutW = MSK_PHONE_LS_REF_W;
					layoutH = MSK_PHONE_LS_REF_H;
					mskSyncProjectsPhoneLandscapeFit();
				}
			} catch (_) {}
			/* Phone PT: ALTID layout i 14 Pro Max-rum (430×932) — samme som DevTools-design (p754) */
			try {
				if (
					mskIsProjectsPhonePortraitViewport() ||
					document.documentElement.classList.contains('msk-projects-phone-portrait')
				) {
					layoutW = MSK_PHONE_PT_REF_W;
					layoutH = MSK_PHONE_PT_REF_H;
					mskApplyProjectsPortraitPhoneCanvasStyles();
				}
			} catch (_) {}
			/* Aldrig layout højere end viewport — undtagen telefon-canvas / phone-LS / phone-PT ref-canvas */
			const phonePtRefCanvas = document.documentElement.classList.contains(
				'msk-projects-phone-pt-ref-canvas'
			);
			if (
				document.body &&
				document.body.classList.contains('projects-page') &&
				!mskIsProjectsPhoneLandscapeViewport() &&
				!phonePtRefCanvas
			) {
				layoutW = Math.round(Math.max(1, Math.min(layoutW, iw)));
				layoutH = Math.round(Math.max(1, Math.min(layoutH, ih)));
			}
			const w = layoutW;
			const h = layoutH;
			let narrow = false;
			try {
				narrow = !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches) || (w > 0 && w <= 640);
			} catch {}
			/* Kort phone landscape: brug samme ellipse som desktop (padding/minRx/extraRy), ikke "narrow phone"-ring */
			let isShortLandscape = false;
			try {
				isShortLandscape = mskIsProjectsShortLandscapeViewport();
			} catch {}
			try {
				if (isShortLandscape) narrow = false;
			} catch {}

			let touchLandscape = false;
			try {
				if (window.matchMedia) {
					touchLandscape = !!window.matchMedia('(max-width: 1024px) and (orientation: landscape) and (hover: none) and (pointer: coarse)').matches;
				}
			} catch {}
			try {
				if (!touchLandscape && mskIsProjectsShortLandscapeViewport()) touchLandscape = true;
			} catch {}
			/* Touch-landscape layout-tweaks (flad ry, mindre padding) — ikke i kort landscape; dér følger vi desktop */
			let touchLayout = touchLandscape && !isShortLandscape;

			const nodeArray = Array.from(nodes);

			const cw = layoutW;
			/* Under rotation kan clientWidth/Height kort give ih<iw selv i portræt — orientation media matcher CSS */
			let portraitOrientation = false;
			let landscapeOrientation = false;
			try {
				portraitOrientation = !!(window.matchMedia && window.matchMedia('(orientation: portrait)').matches);
				landscapeOrientation = !!(window.matchMedia && window.matchMedia('(orientation: landscape)').matches);
			} catch (_) {
				portraitOrientation = false;
				landscapeOrientation = false;
			}
			/* Kun smal telefon: aspect-fallback — ikke tablet (fx byttede mål 1024×1366 i landskab gav portræt-grid) */
			if (!portraitOrientation && ih >= iw && cw <= 640) portraitOrientation = true;
			if (landscapeOrientation || mskIsProjectsTabletLandscapeViewport()) portraitOrientation = false;
			let phonePortraitMedia = false;
			try {
				phonePortraitMedia = !!(
					window.matchMedia &&
					window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches
				);
			} catch (_) {}
			const portraitGridMode =
				!ipadDocEllipse &&
				!forceIpadLandscapeEllipse &&
				document.body &&
				document.body.classList.contains('projects-page') &&
				!mskIsProjectsTabletLandscapeViewport() &&
				!mskIsProjectsShortLandscapeViewport() &&
				(mskIsProjectsPortraitSketchGridViewport() ||
					document.documentElement.classList.contains('msk-projects-phone-portrait') ||
					document.documentElement.classList.contains('msk-projects-ipad-portrait') ||
					(iw <= 640 && ih > iw + 8));

			const phonePortraitGrid =
				portraitGridMode &&
				(mskIsProjectsPhonePortraitViewport() ||
					document.documentElement.classList.contains('msk-projects-phone-portrait'));

			let phoneProfile = null;
			if (phonePortraitGrid) {
				try {
					/* iPad-lock kan lande efter tidlig profile-boot — invalidate så ringFitMul genberegnes */
					if (typeof mskInvalidatePhonePortraitProfileCache === 'function') {
						mskInvalidatePhonePortraitProfileCache();
					}
					/* Profiler ALTID på 14 Pro Max-ref (430×932) — matcher DevTools-design (p754) */
					const profW = MSK_PHONE_PT_REF_W;
					const profH = MSK_PHONE_PT_REF_H;
					if (typeof mskApplyPhonePortraitProfileDocument === 'function') {
						phoneProfile = mskApplyPhonePortraitProfileDocument(profW, profH);
					} else if (typeof mskGetPhonePortraitProfileFactors === 'function') {
						phoneProfile = mskGetPhonePortraitProfileFactors(profW, profH);
					}
				} catch (_) {
					phoneProfile = null;
				}
			}
			const phoneRowSpanAdj = phoneProfile?.rowSpanAdj ?? 1;
			const phoneRowVertMul = phoneProfile?.rowVertMul ?? 1;
			const phoneSafeMarginAdj = phoneProfile?.safeMarginAdj ?? 1;
			const phoneColInsetAdj = phoneProfile?.colInsetAdj ?? 1;
			const phoneNudgeMul = phoneProfile?.nudgeMul ?? 1;
			const phoneNodeMaxVw = phoneProfile?.nodeMaxVw ?? 42;

			/* Telefon: samme grid-tal som iPad portræt-lock, skaleret til smal viewport */
			const scale = portraitGridMode
				? phonePortraitGrid
					? mskProjectsPortraitReferenceScale()
					: Math.max(0.46, Math.min(1, (layoutW || cw || 375) / 768))
				: 1;

			// Portrait mobile: 5-row sketch layout (2+2+brain+2+2) — identisk telefon + iPad portræt.
			if (portraitGridMode) {
				try { container.classList.add('projects-mindmap--portrait'); } catch {}
					layoutW = Math.round(Math.max(1, window.innerWidth || layoutW || 375));
					layoutH = Math.round(Math.max(1, window.innerHeight || layoutH || 667));
					/*
					 * Telefon portræt + Safari-chrome: layout i design-boks (screen/ref-aspect),
					 * ikke den korte VV — ellers divergerer fra DevTools (p751).
					 */
					try {
						if (
							phonePortraitGrid ||
							document.documentElement.classList.contains('msk-projects-phone-portrait')
						) {
							mskApplyProjectsPortraitPhoneCanvasStyles();
							const design = mskProjectsPhonePortraitDesignBox();
							if (design.w >= 200 && design.h >= 300) {
								layoutW = design.w;
								layoutH = design.h;
							}
						}
					} catch (_) {}
					const brainEl = brain || container.querySelector('.brain');
					let NAV_H = 52;
					try {
						const nb = document.querySelector('.navbar');
						if (nb && nb.getBoundingClientRect) NAV_H = Math.round(nb.getBoundingClientRect().bottom);
					} catch {}
					let portraitBandH = layoutH;
					try {
						const phonePtRef = document.documentElement.classList.contains(
							'msk-projects-phone-pt-ref-canvas'
						);
						if (!phonePtRef) {
							const pvBand = mskProjectsPortraitGridLayoutPx();
							const capH = Math.min(pvBand.h || layoutH || ih, ih, layoutH || ih);
							portraitBandH = capH > 0 ? capH : Math.min(layoutH, ih);
						}
					} catch (_) {
						portraitBandH = layoutH;
					}
					// Nodes use translate(-50%,-50%); row Y is the *center*. Margins + compressed band so the map fits portrait height.
					const phoneGridLock = phonePortraitGrid ? mskGetProjectsIpadPortraitLock()?.grid : null;
					/*
					 * Telefon: safe-pad i rigtige px (ikke kun ×tiny portraitScale) —
					 * ellers klippes ydre ringe når boblerne bliver større (p330).
					 */
					const phoneSafePadTop = phonePortraitGrid
						? Math.max(44, Math.round(56 * phoneSafeMarginAdj))
						: Math.round(36 * scale * phoneSafeMarginAdj);
					const phoneSafePadBottom = phonePortraitGrid
						? Math.max(48, Math.round(60 * phoneSafeMarginAdj))
						: Math.round(40 * scale * phoneSafeMarginAdj);
					const safeTop = NAV_H + (phonePortraitGrid ? phoneSafePadTop : Math.round(36 * scale * phoneSafeMarginAdj));
					let safeBottom =
						portraitBandH -
						(phonePortraitGrid ? phoneSafePadBottom : Math.round(40 * scale * phoneSafeMarginAdj)) -
						mskSafeAreaInsetBottomPx();
					if (safeBottom < safeTop + 120) {
						safeBottom = portraitBandH - (phonePortraitGrid ? phoneSafePadBottom : Math.round(40 * scale * phoneSafeMarginAdj));
					}
					const edgePad = Math.max(
						18,
						Math.round((phonePortraitGrid ? 36 : 52) * scale * phoneSafeMarginAdj)
					);
					const minX = edgePad;
					const maxX = layoutW - edgePad;
					/* Telefon: lidt indryk vs tablet, så ringe ikke klipper sider */
					const colLeftMul = phonePortraitGrid ? 0.24 + (1 - phoneColInsetAdj) * 0.04 : 0.22;
					const colRightMul = phonePortraitGrid ? 0.76 - (1 - phoneColInsetAdj) * 0.04 : 0.78;
					const baseLeft = Math.max(
						minX,
						Math.min(maxX, layoutW * colLeftMul)
					);
					const baseRight = Math.max(
						minX,
						Math.min(maxX, layoutW * colRightMul)
					);
					const phoneRingMul = phonePortraitGrid ? 1 : 0.72;
					let maxW = Math.min(
						Math.floor((phonePortraitGrid ? 300 * phoneRingMul : 300) * scale),
						Math.max(
							72,
							Math.floor(
								layoutW *
									(phonePortraitGrid ? (phoneNodeMaxVw / 100) * phoneRingMul : 0.42)
							)
						)
					);
					const nudgeMul = phonePortraitGrid ? phoneNudgeMul : 1;
					const tilts = [-1, 1, -2, 0.5, -1.5, 2, -0.5, 1.5];

					const rowOffsets = [
						Math.round(-14 * scale),
						Math.round(-14 * scale),
						0,
						Math.round(-10 * scale),
						Math.round(-14 * scale),
					];

					function rowXs(rowIndex) {
						const off = rowOffsets[rowIndex - 1] ?? 0;
						let lx = baseLeft + off;
						let rx = baseRight - off;
						lx = Math.max(minX, Math.min(maxX, lx));
						rx = Math.max(minX, Math.min(maxX, rx));
						if (rx - lx < 150) {
							const mid = (lx + rx) / 2;
							lx = Math.max(minX, mid - 75);
							rx = Math.min(maxX, mid + 75);
						}
						return { lx, rx };
					}

					const portraitGridLiftY = phonePortraitGrid
						? Math.round((phoneGridLock?.liftY ?? 24) * scale)
						: Math.round(
								(mskUseProjectsIpadPortraitLock()
									? (mskGetProjectsIpadPortraitLock().grid.liftY || 24)
									: 24) * scale
							);

					function rowY(rowIndex) {
						const pad = Math.round(4 * scale);
						const y1 = safeTop + pad;
						const y5 = safeBottom - pad;
						const full = y5 - y1;
						let rowSpanMul = phonePortraitGrid
							? (phoneGridLock?.rowSpanMul ?? 0.88) * phoneRowSpanAdj
							: mskUseProjectsIpadPortraitLock()
								? (mskGetProjectsIpadPortraitLock().grid.rowSpanMul || 0.88)
								: 0.88;
						/* Telefon: aldrig mere end ~94% af safe-båndet (ydre ringe har radius uden for center) */
						if (phonePortraitGrid) rowSpanMul = Math.min(0.94, rowSpanMul);
						const span = full * rowSpanMul;
						const mid = (y1 + y5) / 2;
						const y1c = mid - span / 2;
						const step = span / 4;
						return y1c + (rowIndex - 1) * step - portraitGridLiftY;
					}

					function styleNode(node, tiltIndex) {
						node.style.setProperty('position', 'absolute', 'important');
						node.style.setProperty('right', 'auto', 'important');
						node.style.setProperty('bottom', 'auto', 'important');
						node.style.setProperty('margin-left', '0', 'important');
						node.style.setProperty('margin-top', '0', 'important');
						node.style.setProperty('max-width', `${maxW}px`, 'important');
						node.style.setProperty('text-align', 'center', 'important');
						node.style.setProperty('white-space', 'normal', 'important');
						node.style.setProperty('line-height', '1.05', 'important');
						node.style.setProperty(
							'transform',
							`translate(-50%, -50%) rotate(${tilts[tiltIndex % tilts.length] ?? 0}deg)`,
							'important'
						);
					}

					const plan = [
						{ key: 'repop', row: 1, side: 'left', match: (h) => h.includes('repop') },
						{ key: 'naturli', row: 1, side: 'right', match: (h) => h.includes('naturli') },
						{ key: 'durex', row: 2, side: 'left', match: (h) => h.includes('durex') },
						{ key: 'unge', row: 2, side: 'right', match: (h) => h.includes('unge-mod-uv') },
						{ key: 'twister', row: 4, side: 'left', match: (h) => h.includes('twister') },
						{ key: 'kobajer', row: 4, side: 'right', match: (h) => h.includes('kobajer') },
						{ key: 'brainfarts', row: 5, side: 'left', match: (h) => h.includes('brainfarts') },
						{ key: 'byens', row: 5, side: 'right', match: (h) => h.includes('byens-landhandel') },
					];

					const placed = [];
					for (let i = 0; i < plan.length; i++) {
						const p = plan[i];
						const node = nodeArray.find((n) => p.match((n.getAttribute('href') || '').toLowerCase()));
						if (!node) continue;
						styleNode(node, i);
						if (phonePortraitGrid && p.key === 'repop') {
							const repopMaxW = Math.min(
								Math.floor(maxW * 1.52),
								Math.max(72, Math.floor(layoutW * 0.62))
							);
							node.style.setProperty('max-width', `${repopMaxW}px`, 'important');
						}
						if (phonePortraitGrid && p.key === 'kobajer') {
							const kobajerMaxW = Math.min(
								Math.floor(maxW * 1.48),
								Math.max(72, Math.floor(layoutW * 0.56))
							);
							node.style.setProperty('max-width', `${kobajerMaxW}px`, 'important');
						}
						if (p.key === 'durex' || p.key === 'unge') {
							const fs = parseFloat(window.getComputedStyle(node).fontSize) || 16;
							node.style.setProperty('font-size', `${Math.max(10, fs * 0.86)}px`, 'important');
						}
						if (p.key === 'brainfarts' || p.key === 'byens') {
							node.style.setProperty('width', 'auto', 'important');
							node.style.setProperty('min-width', '0', 'important');
						}
						let y = rowY(p.row);
						if (p.key === 'repop') y -= Math.round(8 * scale);
						if (p.key === 'kobajer') y -= Math.round(6 * scale);
						const { lx, rx } = rowXs(p.row);
						let x = (p.side === 'left') ? lx : rx;
						if (p.key === 'kobajer') y += Math.round(40 * scale * nudgeMul);
						/* Brainfarts: lidt mod højre så boblen ikke klipper i venstre kant */
						if (p.key === 'brainfarts') x += Math.round(32 * scale * nudgeMul);
						/* Twister: mod højre + lidt højere (cirkel + indhold, kun portræt-grid) */
						if (p.key === 'twister') {
							x += Math.round(28 * scale * nudgeMul);
							y -= Math.round(12 * scale);
						}
						/* Telefon-portræt: Twister (cirkel + indhold) lidt mere til højre */
						if (phonePortraitGrid && p.key === 'twister') {
							x += Math.round(38 * scale * nudgeMul);
						}
						/* Repop: længere ind så den større oval ikke klipper i venstre kant */
						if (p.key === 'repop') x += Math.round(48 * scale * nudgeMul);
						/* Byens: træk mod venstre så cirkel + tekst ikke klipper i højre kant */
						if (p.key === 'byens') x -= Math.round(38 * scale * nudgeMul);
						/* Alt under hjernen (række 4–5): endnu tættere på hjernen (kun portræt-grid) */
						if (p.row >= 4) y -= Math.round(22 * scale);
						if (p.row === 5) y -= Math.round(18 * scale);
						// Wide charcoal circle + translate(-50%): keep center inset so the left edge stays on-screen.
						if (p.key === 'durex') x += Math.round(38 * scale * nudgeMul);
						if (phonePortraitGrid && p.key === 'durex') {
							x += Math.round(8 * scale);
						}
						// Right column: pull toward center so the circle fits (smaller asset + translate -50%).
						if (p.key === 'unge') x -= Math.round(28 * scale * nudgeMul);
						/* Øverste rækker (over hjernen): finjuster mod hjernen (mindre ned = højere op på skærmen) */
						if (p.row <= 2) y += Math.round(12 * scale);
						/* Række 1 (Repop + Naturlig) */
						if (p.row === 1) y += Math.round(4 * scale);
						/* Repop: ekstra i portrait-grid (kun denne node, ikke Naturlig) */
						if (p.key === 'repop' && !phonePortraitGrid) y += Math.round(10 * scale);
						/* Telefon portræt: Repop-cirkel + indhold lidt op (p742) */
						if (phonePortraitGrid && p.key === 'repop') {
							y -= Math.round(16 * scale);
						}
						/* Telefon: øverste/nederste række lidt ind — men langt mindre end før (tablet-proportioner) */
						if (phonePortraitGrid && p.row === 1) {
							if (p.key === 'repop') x += Math.round(10 * scale);
							if (p.key === 'naturli') x -= Math.round(10 * scale);
						}
						if (phonePortraitGrid && p.row === 5) {
							if (p.key === 'brainfarts') x += Math.round(10 * scale);
							/* p835: Byens +10 design-px til højre */
							if (p.key === 'byens') x += Math.round(10 * scale);
						}
						/* Nederste række (Brainfarts, Byens): lidt ned — cirkler + indhold; streger følger i createConnectingLines */
						if (p.key === 'brainfarts' || p.key === 'byens') {
							y += Math.round(50 * scale * nudgeMul * phoneRowVertMul);
						}
						let tabletPortrait = false;
						try {
							tabletPortrait = !!mskIsProjectsTabletPortraitViewport();
						} catch (_) {
							tabletPortrait = false;
						}
						/* iPad + telefon portræt: Kø-Bajer noden lidt ned (låst værdi i lock-fil) */
						if ((tabletPortrait || phonePortraitGrid) && p.key === 'kobajer') {
							const kobExtraY = mskGetProjectsIpadPortraitLock()?.grid?.kobajerNodeExtraY || 16;
							y += Math.round(kobExtraY * scale);
						}
						/* Telefon portræt: Kø-Bajer mod højre — clear Twister-oval (p810: +14 design-px) */
						if (phonePortraitGrid && p.key === 'kobajer') {
							x += Math.round(12 * scale) + 14;
						}
						x = Math.max(minX, Math.min(maxX, x));
						node.style.setProperty('left', `${x}px`, 'important');
						node.style.setProperty('top', `${y}px`, 'important');
						try {
							node.dataset.mskGridCx = String(Math.round(x));
							node.dataset.mskGridCy = String(Math.round(y));
						} catch (_) {}
						placed.push(node);
					}

					try {
						let portraitGridBrain = portraitGridMode || mskIsProjectsPortraitGridDocumentMode();
						if (brainEl) {
							brainEl.style.setProperty('position', 'absolute', 'important');
							if (portraitGridBrain) {
								brainEl.style.setProperty('left', `${Math.round(layoutW / 2)}px`, 'important');
								let brainY = Math.round(rowY(3));
								if (phonePortraitGrid) {
									const brainVertMul =
										phoneProfile && phoneProfile.hRatio < 1
											? 0.82 + 0.18 * phoneProfile.hRatio
											: 1;
									brainY += Math.round(34 * scale * brainVertMul);
								}
								brainEl.style.setProperty('top', `${brainY}px`, 'important');
							} else {
								brainEl.style.setProperty('left', 'calc(50% + 30px)', 'important');
								brainEl.style.setProperty('top', 'calc(50% + 42px)', 'important');
							}
							brainEl.style.setProperty('right', 'auto', 'important');
							brainEl.style.setProperty('bottom', 'auto', 'important');
							brainEl.style.setProperty('transform', 'translate(-50%, -50%)', 'important');
						}
					} catch {}

					try {
						const y1 = rowY(1);
						const y2 = rowY(2);
						const step = Math.max(40, y2 - y1);
						let maxH = 0;
						placed.forEach((n) => {
							const r = n.getBoundingClientRect();
							if (r && r.height) maxH = Math.max(maxH, r.height);
						});
						if (maxH > step * 0.92) {
							const k = Math.max(0.82, Math.min(1, (step * 0.92) / maxH));
							placed.forEach((n) => {
								const fs = parseFloat(window.getComputedStyle(n).fontSize) || 16;
								n.style.setProperty('font-size', `${Math.max(10, fs * k)}px`, 'important');
							});
						}
					} catch {}

					ensureProjectsMobileInlineBadges();
					hideStandaloneDandDForProjectsMindmapPortrait(container);
					mskHideProjectsPortraitEllipseExtras(container);
					mskApplyProjectsPortraitPhoneCanvasStyles();
					return;
				}

			const enteringTabletEllipse =
				hadPortraitArtifactsBeforeMode ||
				container.classList.contains('projects-mindmap--portrait');
			try {
				container.classList.remove('projects-mindmap--portrait');
			} catch {}
			if (
				enteringTabletEllipse &&
				(tabletLandscapeLayout || scrollLockLandscape || ipadDocEllipse || phoneLandscapeEllipse)
			) {
				mskProjectsMindmapClearPortraitGridArtifacts();
				clearProjectsMindmapPortraitInlineStylesForEllipseLayout();
				try {
					void brain.offsetHeight;
				} catch {}
			}

			/* Ellipse: mål hjernens centrum EFTER portrait-inline er væk — ellers matcher rotation ikke cold load i landscape. */
			const containerRect = container.getBoundingClientRect();
			const brainRect = brain.getBoundingClientRect();
			const svgForLayout = document.querySelector('.connecting-lines');
			const brainCenter = svgCenterFromRect(svgForLayout, brainRect, containerRect);
			let centerX = Math.round(brainCenter.x);
			let centerY = Math.round(brainCenter.y);

			let tabletLandscape = !!ipadDocEllipse || !!forceIpadLandscapeEllipse;
			try {
				if (!tabletLandscape) tabletLandscape = !!mskIsProjectsTabletLandscapeViewport();
			} catch (_) {
				tabletLandscape = !!ipadDocEllipse;
			}
			if (tabletLandscape) touchLayout = false;
			if (tabletLandscape) {
				let navH = 52;
				try {
					const forced = parseFloat(document.documentElement.dataset.mskPreviewNavH || '');
					if (forced > 8) navH = Math.round(forced);
					else {
						let nb = null;
						try {
							if (window.parent && window.parent !== window) {
								nb = window.parent.document.querySelector('.navbar');
							}
						} catch (_) {}
						if (!nb) nb = document.querySelector('.navbar');
						if (nb && nb.getBoundingClientRect) {
							const bottom = Math.round(nb.getBoundingClientRect().bottom);
							if (bottom > 8) navH = bottom;
						}
					}
				} catch (_) {}
				const bandTop = navH + Math.round(12 * scale);
				const bandBottom = layoutH - Math.round(12 * scale);
				centerY = Math.round((bandTop + bandBottom) / 2) - MSK_PROJECTS_IPAD_LS_LAYOUT_UP_PX;
				centerX = Math.round(layoutW / 2) - MSK_PROJECTS_IPAD_LS_LAYOUT_LEFT_PX;
				try {
					brain.style.setProperty('position', 'absolute', 'important');
					brain.style.setProperty('left', `${centerX}px`, 'important');
					brain.style.setProperty('top', `${centerY}px`, 'important');
					brain.style.setProperty('right', 'auto', 'important');
					brain.style.setProperty('bottom', 'auto', 'important');
					brain.style.setProperty('transform', 'translate(-50%, -50%)', 'important');
				} catch (_) {}
			} else if (isShortLandscape) {
				/* p462: phone-LS i ref-rum — venstre-shift som på 14 Pro Max */
				try {
					mskSyncProjectsPhoneLandscapeFit();
				} catch (_) {}
				centerX = Math.round(layoutW / 2) - MSK_PROJECTS_PHONE_LS_LAYOUT_LEFT_PX;
				centerY = Math.round(layoutH / 2);
				try {
					brain.style.setProperty('position', 'absolute', 'important');
					brain.style.setProperty('left', `${centerX}px`, 'important');
					brain.style.setProperty('top', `${centerY}px`, 'important');
					brain.style.setProperty('right', 'auto', 'important');
					brain.style.setProperty('bottom', 'auto', 'important');
					brain.style.setProperty('transform', 'translate(-50%, -50%)', 'important');
				} catch (_) {}
			}

			// Use an ellipse ring (rx > ry). On phones, drop the desktop min radius (200px) or left/right nodes clip off-screen.
			/* Mindre side-padding → større rx → ringen bredere mod venstre/højre */
			let paddingX = 165;
			let paddingY = 215;
			let extraRy = 120;
			let minRx = 200;
			let minRy = 170;
			if (tabletLandscape) {
				/* iPad landskab: bred desktop-lignende ellipse (ikke cirkulær/klemt) */
				paddingX = 128;
				paddingY = 188;
				extraRy = 48;
				minRx = 160;
				minRy = 120;
			}
			if (narrow) {
				paddingX = Math.max(36, w * 0.10);
				paddingY = Math.max(42, h * 0.09);
				extraRy = 0;
				minRx = 48;
				minRy = 48;
			}
			/* Bred landscape (fx tablet), ikke kort phone landscape: mindre side-padding → større rx */
			if (touchLayout && w > h && !narrow) {
				paddingX = Math.min(paddingX, 64);
			}
			let rx = Math.max(minRx, (w / 2) - paddingX);
			let ry = Math.max(minRy, (h / 2) - paddingY) + extraRy;
			if (tabletLandscape) {
				ry = Math.min(ry, Math.max(minRy, layoutH * 0.34));
				rx = Math.min(rx, layoutW * 0.445);
				/* Som computer: tydelig vandret ellipse */
				rx = Math.max(rx, Math.round(ry * 1.48));
				rx = Math.min(rx, layoutW * 0.445);
			}
			if (narrow) {
				const capX = Math.max(64, w * 0.36);
				const capY = Math.max(72, h * 0.36);
				rx = Math.min(rx, capX);
				ry = Math.min(ry, capY);
			}
			/* Lav landscape (tablet m.m.): flad ry — spring over i kort landscape (desktop ellipse) */
			try {
				if (touchLayout && w > h) {
					const flatRy =
						!narrow && mskIsProjectsShortLandscapeViewport()
							? Math.max(195, h * 0.64)
							: Math.max(152, h * 0.44);
					ry = Math.min(ry, flatRy);
				}
			} catch {}
			/*
			 * Telefon/kort landskab (p461): p460-højde + mere længde/bredde.
			 * visPadX mellem p456 (118) og p457 (72) — undgå ring-clip.
			 */
			try {
				if (isShortLandscape && !narrow) {
					let fit = MSK_PROJECTS_LANDSCAPE_FIT;
					try {
						mskSyncProjectsPhoneLandscapeFit();
					} catch (_) {}
					try {
						const cs = window.getComputedStyle(container);
						const v = parseFloat(cs.getPropertyValue('--projectsLandscapeFit') || '');
						if (Number.isFinite(v) && v >= 0.25 && v <= 1) fit = v;
					} catch (_) {}
					const deskRatio = 1.85; /* målt på computer ~611/331 */
					/* Ref-canvas er allerede 932×430 — fit kompenseres i CSS scale; brug design-fit 0.88 */
					const fitSafe = Math.max(0.5, MSK_PROJECTS_LANDSCAPE_FIT);
					const visPadX = 88;
					const visPadY = 34;
					rx = Math.round((layoutW / 2 - visPadX) / fitSafe);
					ry = Math.round(rx / deskRatio);
					const ryMax = Math.round((layoutH / 2 - visPadY) / fitSafe);
					if (ry > ryMax) {
						ry = Math.max(100, ryMax);
					}
				}
			} catch {}
			const shortLsRing = false;
			const n = nodeArray.length || 1;
			// Start at top (-90deg) and go clockwise (samme 8-trins rytme som computer).
			const startAngle = -Math.PI / 2;
			const step = (Math.PI * 2) / n;

			// Preserve the existing "sketchy tilt" vibe without affecting positioning.
			const tilts = [-1, 1, -2, 0.5, -1.5, 2, -0.5, 1.5];

			// Anchor each tab by its CENTER so varying text widths/heights don't break the circle.
			nodeArray.forEach((node, i) => {
				const angle = startAngle + i * step;
				const rxEff = shortLsRing ? rx * 1.09 : rx;
				const ryEff = shortLsRing ? ry * 1.09 : ry;
				let x = centerX + rxEff * Math.cos(angle);
				let y = centerY + ryEff * Math.sin(angle);
				const href = (node.getAttribute('href') || '').toLowerCase();
				const shortLs = shortLsRing;

				/* Top/bund-ind — short LS: mindre pull så vi bruger højden */
				if (Math.sin(angle) < -0.12) {
					const topPull = tabletLandscape ? 0 : shortLs ? 16 : isShortLandscape ? 4 : 26;
					y += Math.round(topPull * scale);
				}

				if (Math.sin(angle) > 0.38) {
					const botPull = tabletLandscape ? 0 : shortLs ? 0 : isShortLandscape ? 4 : 38;
					y -= botPull;
				}

				if (href.includes('repop')) {
					y += touchLayout ? 14 : tabletLandscape ? 10 : isShortLandscape ? 4 : 35;
				}

				const deskLike =
					tabletLandscape ||
					isShortLandscape ||
					(!narrow && !isShortLandscape && w >= 1025);
				try {
					if (deskLike && !isShortLandscape) {
						const leftPush = Math.round(56 * scale);
						if (
							href.includes('byens-landhandel') ||
							href.includes('brainfarts') ||
							href.includes('kobajer')
						) {
							x -= leftPush;
						}
					}
				} catch {}
				try {
					if (deskLike && href.includes('unge-mod-uv') && !isShortLandscape) {
						y += Math.round(46 * scale);
						x += Math.round(56 * scale);
					}
				} catch {}
				try {
					if (deskLike && href.includes('twister') && !isShortLandscape) {
						y += Math.round(14 * scale);
					}
				} catch {}
				x = Math.round(x);
				y = Math.round(y);

				if (tabletLandscape || isShortLandscape) {
					/* Short LS: efter venstre-shift — lidt mindre pad til venstre, mere til højre */
					const padXL = isShortLandscape
						? Math.round(72 * scale)
						: href.includes('brainfarts')
							? Math.round(118 * scale)
							: Math.round(72 * scale);
					const padXR = isShortLandscape
						? Math.round(100 * scale)
						: padXL;
					let bandTopClamp = Math.round(isShortLandscape ? 36 * scale : 44 * scale);
					try {
						const nb = document.querySelector('.navbar');
						if (nb && nb.getBoundingClientRect) {
							bandTopClamp = Math.max(
								bandTopClamp,
								Math.round(nb.getBoundingClientRect().bottom + (isShortLandscape ? 4 : 14))
							);
						}
					} catch (_) {}
					const bandBottomClamp = layoutH - Math.round(isShortLandscape ? 36 * scale : 18 * scale);
					if (href.includes('durex') && !isShortLandscape) {
						const durexMaxX = layoutW - Math.round(72 * scale);
						x = Math.max(padXL, Math.min(durexMaxX, x));
					} else {
						x = Math.max(padXL, Math.min(layoutW - padXR, x));
					}
					y = Math.max(bandTopClamp, Math.min(bandBottomClamp, y));
					try {
						/*
						 * Phone LS: TWISTER lavere (som før p517) — absolute-placering + ekstra dy
						 * så ovalen ikke klæber op under hjernen (relative-flow blandt absolute-søskende fejlede).
						 */
						if (mskIsProjectsPhoneLandscapeViewport() && href.includes('twister')) {
							const twMaxY = Math.round(
								centerY + Math.min(ryEff * 0.58, layoutH * 0.28)
							);
							y = Math.min(y, Math.max(bandTopClamp + 24, twMaxY));
							/* Tillad lidt under bandBottom — ellers cap’er 36px-pad Twister for højt */
							y = Math.min(layoutH - Math.round(10 * scale), y + Math.round(96 * scale));
						}
					} catch (_) {}
					try {
						/* Phone LS: KØ-BAJER nede/venstre — inde på papiret så oval+tekst ikke klippes */
						if (mskIsProjectsPhoneLandscapeViewport() && href.includes('kobajer')) {
							const kobRingHalfW = Math.round(Math.min(layoutW * 0.14, 118));
							const kobRingHalfH = Math.round(Math.min(layoutH * 0.26, 108));
							/* Phone LS ref-canvas (932×430): samme nudge som godkendt 14 Pro Max */
							x = kobRingHalfW - 16;
							y = layoutH - kobRingHalfH + 56;
						}
					} catch (_) {}
					try {
						/* Phone LS: Byens lidt ned — fri af MENU; streg følger node-rect i createConnectingLines */
						if (mskIsProjectsPhoneLandscapeViewport() && href.includes('byens-landhandel')) {
							y += Math.round(36 * scale);
							y = Math.min(bandBottomClamp, y);
						}
					} catch (_) {}
				}

				node.style.setProperty('position', 'absolute', 'important');
				node.style.setProperty('left', `${x}px`, 'important');
				node.style.setProperty('top', `${y}px`, 'important');
				node.style.setProperty('right', 'auto', 'important');
				node.style.setProperty('bottom', 'auto', 'important');
				node.style.setProperty('margin-left', '0', 'important');
				node.style.setProperty('margin-top', '0', 'important');

				// Center + tilt (Købajer phone LS: 0° så titel+Kravling står lige).
				let nodeTilt = tilts[i] ?? 0;
				try {
					if (mskIsProjectsPhoneLandscapeViewport() && href.includes('kobajer')) {
						nodeTilt = 0;
					}
				} catch (_) {}
				node.style.setProperty(
					'transform',
					`translate(-50%, -50%) rotate(${nodeTilt}deg)`,
					'important'
				);

				// BRAINFARTS-label: phone = op i cirklen; ellers let højre-nudge.
				if (href.includes('brainfarts')) {
					const title = node.querySelector('.project-node__title');
					const phoneBf =
						!!mskIsProjectsPhoneLandscapeViewport() ||
						!!mskIsProjectsPhonePortraitViewport() ||
						!!mskIsProjectsShortLandscapeViewport();
					if (title) {
						title.style.display = 'inline-block';
						if (phoneBf) {
							title.style.setProperty('transform', 'translateY(6px)', 'important');
							const titleImg = node.querySelector('.project-node__title-img--brainfarts');
							if (titleImg) {
								const ptOnly =
									!!mskIsProjectsPhonePortraitViewport() ||
									document.documentElement.classList.contains('msk-projects-phone-portrait');
								/* p823: phone PT — behold CSS scale; LS beholder translateY(0) */
								if (ptOnly) titleImg.style.removeProperty('transform');
								else titleImg.style.setProperty('transform', 'translateY(0)', 'important');
							}
						} else {
							title.style.transform = 'translateX(3px)';
						}
					} else {
						let label = node.querySelector('.node-label');
						if (!label) {
							label = document.createElement('span');
							label.className = 'node-label';
							label.textContent = node.textContent;
							node.textContent = '';
							node.appendChild(label);
						}
						label.style.display = 'inline-block';
						label.style.transform = phoneBf ? 'translateY(6px)' : 'translateX(3px)';
					}
				}
			});

			try {
				mskApplyUngeModUvIpadLandscapeTitleNudge();
			} catch (_) {}
			try {
				mskApplyDurexIpadLandscapeTitleNudge();
			} catch (_) {}
			try {
				mskApplyTwisterIpadLandscapeTitleNudge();
			} catch (_) {}

			// Keep the D&AD logo aligned after node layout updates
			createAndPositionDandDLogo();
			createAndPositionTwisterDandDLine();
			createAndPositionRepopKravlingLine();
			createAndPositionKravlingNomineretBadge();
			createAndPositionKobajerArrow();
			ensureProjectsMobileInlineBadges();
			hideStandaloneDandDForProjectsMindmapPortrait(container);
			try {
				if (ipadDocEllipse || tabletLandscape) {
					container.classList.add('projects-mindmap--ready');
					container.dataset.mskMindmapLayout = `${layoutW}x${layoutH}`;
				}
			} catch (_) {}
			try {
				ensureBrainfartsInlineSignForTabletLandscape();
			} catch (_) {}
			try {
				mskEnsureBrainfartsPhoneLandscapeInlineSign();
			} catch (_) {}
			try {
				mskEnsureKravlingPhoneLandscapeInlineBadge();
			} catch (_) {}
			try {
				mskEnsureDandDPhoneLandscapeInlineBadge();
			} catch (_) {}
			try {
				mskEnsureKobajerPhoneLandscapeInlineBadge();
			} catch (_) {}
		}

		/** iPad landskab: “Under ombygning” inde i BRAINFARTS-cirklen — ikke den store desktop-pil. */
		function ensureBrainfartsInlineSignForTabletLandscape() {
			try {
				mskApplyBrainfartsIpadLandscapeConstructionSign();
			} catch (_) {}
		}

		/** Mobile CSS hides standalone Kravling/D&AD badges; show copies inside REPOP / KØ-BAJER / TWISTER / BRAINFARTS nodes. */
		function ensureProjectsMobileInlineBadges() {
			try {
				if (!document.body || !document.body.classList.contains('projects-page')) return;
				const container = document.querySelector('.brainstorm-container');
				if (!container) return;
				let narrow = false;
				try {
					narrow = !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
				} catch {}
				const cw = container.getBoundingClientRect().width;
				if (mskIsProjectsTabletLandscapeViewport()) {
					/* Tablet LS: fritstående badges — fjern inline Kravling/D&AD/Kobajer */
					container
						.querySelectorAll(
							'.kravling-nomineret-badge--inline, .dandd-badge--inline, .kobajer-kravling-2024-badge--inline'
						)
						.forEach((el) => {
							try {
								el.remove();
							} catch (_) {}
						});
					return;
				}
				if (
					!mskIsProjectsTabletLandscapeViewport() &&
					(mskIsProjectsPhoneLandscapeViewport() || mskIsProjectsShortLandscapeViewport())
				) {
					/* Phone LS: Kravling/D&AD/Kobajer/Brainfarts inline i cirklerne */
					try {
						mskEnsureBrainfartsPhoneLandscapeInlineSign();
					} catch (_) {}
					try {
						mskEnsureKravlingPhoneLandscapeInlineBadge();
					} catch (_) {}
					try {
						mskEnsureDandDPhoneLandscapeInlineBadge();
					} catch (_) {}
					try {
						mskEnsureKobajerPhoneLandscapeInlineBadge();
					} catch (_) {}
					return;
				}
				if (
					!(
						narrow ||
						cw <= 640 ||
						mskIsProjectsTabletPortraitViewport() ||
						mskIsProjectsPhonePortraitViewport()
					)
				)
					return;

				function stackNode(el) {
					if (!el) return;
					el.style.setProperty('display', 'flex', 'important');
					el.style.setProperty('flex-direction', 'column', 'important');
					el.style.setProperty('align-items', 'center', 'important');
					el.style.setProperty('justify-content', 'center', 'important');
				}

				const repop = container.querySelector('a[href*="repop"]');
				stackNode(repop);
				if (repop && !repop.querySelector('.kravling-nomineret-badge--inline')) {
					const el = document.createElement('div');
					el.className = 'kravling-nomineret-badge kravling-nomineret-badge--inline';
					el.setAttribute('aria-hidden', 'true');
					el.innerHTML = `
						<div class="kravling-line1">KRAVLINGPRISEN</div>
						<div class="kravling-line2">NOMINERET</div>
						<div class="kravling-line3">2025</div>
					`;
					repop.appendChild(el);
				}

				const kob = container.querySelector('a[href*="kobajer"]');
				stackNode(kob);
				if (kob && !kob.querySelector('.kobajer-kravling-2024-badge--inline')) {
					const el = document.createElement('div');
					el.className = 'kobajer-kravling-2024-badge kobajer-kravling-2024-badge--inline';
					el.setAttribute('aria-hidden', 'true');
					el.innerHTML = `
						<div class="kobajer-kravling-2024-text">
							<div class="kravling-line1">KRAVLINGPRISEN</div>
							<div class="kravling-line2">NOMINERET</div>
							<div class="kravling-line3">2024</div>
						</div>
					`;
					kob.appendChild(el);
				}

				const tw = container.querySelector('a[href*="twister"]');
				stackNode(tw);
				if (tw && !tw.querySelector('.dandd-badge--inline')) {
					const el = document.createElement('div');
					el.className = 'dandd-badge dandd-badge--inline';
					el.setAttribute('aria-hidden', 'true');
					const logo = document.createElement('img');
					logo.className = 'dandd-logo';
					logo.alt = 'D&AD';
					logo.src = 'assets/D&AD LOGO.webp';
					logo.onerror = () => {
						logo.onerror = null;
						logo.src = 'assets/D&AD logo.webp';
					};
					const winner = document.createElement('img');
					winner.className = 'dandd-winner';
					winner.alt = 'D&AD VINDER';
					winner.src = 'assets/D&AD VINDER.webp';
					el.appendChild(logo);
					el.appendChild(winner);
					tw.appendChild(el);
				}

				const bf = container.querySelector('a[href*="brainfarts"]');
				stackNode(bf);
				if (bf && !bf.querySelector('.brainfarts-build__sign--inline')) {
					const img = document.createElement('img');
					img.className = 'brainfarts-build__sign--inline';
					img.alt = '';
					img.draggable = false;
					img.src = `assets/${encodeURIComponent('Under ombygning.webp')}`;
					img.setAttribute('aria-hidden', 'true');
					bf.appendChild(img);
				}
				try {
					mskEnsureBrainfartsPhoneLandscapeInlineSign();
				} catch (_) {}
				try {
					mskApplyBrainfartsIpadLandscapeConstructionSign();
				} catch (_) {}
			} catch {}
		}

		// Create fart clouds
		function createFartClouds() {
			if (!fartLayer) return;

			const cloud = document.createElement('div');
			cloud.className = 'fart-cloud';

			// Spawn from the brain "butt" area: slightly under/right inside fartLayer
			const size = 18 + Math.random() * 18;
			const left = 58 + Math.random() * 14;
			const top = 50 + Math.random() * 14;

			// Move UP only
			const dy = -(80 + Math.random() * 90);
			const scale = 1.2 + Math.random() * 1.0;
			const dur = 0.9 + Math.random() * 0.8;

			cloud.style.left = `${left}%`;
			cloud.style.top = `${top}%`;
			cloud.style.width = `${size}px`;
			cloud.style.height = `${size}px`;
			cloud.style.setProperty('--dy', `${dy}px`);
			cloud.style.setProperty('--scale', String(scale));
			cloud.style.setProperty('--dur', `${dur}s`);

			if (Math.random() < 0.33) cloud.classList.add('light');
			if (Math.random() < 0.33) cloud.classList.add('dark');

			fartLayer.appendChild(cloud);
			window.setTimeout(() => cloud.remove(), (dur * 1000) + 250);
		}

		// Brain blush (cheeks) - small red dot patches on the brain itself
		function createBrainBlush() {
			if (!brain) return;
			// Avoid duplicates
			if (brain.querySelector('.brain-blush')) return;

			const left = document.createElement('div');
			left.className = 'brain-blush left';
			const right = document.createElement('div');
			right.className = 'brain-blush right';

			brain.appendChild(left);
			brain.appendChild(right);
		}

		// Place D&AD logo to the right of TWISTER tab (projects page)
		function createAndPositionDandDLogo() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			if (container.classList.contains('projects-mindmap--portrait') || mskIsProjectsPortraitGridDocumentMode()) return;
			/* Telefon LS: D&AD bor inde i TWISTER — ikke fritstående */
			if (
				!mskIsProjectsTabletLandscapeViewport() &&
				(mskIsProjectsPhoneLandscapeViewport() || mskIsProjectsShortLandscapeViewport())
			) {
				try {
					mskEnsureDandDPhoneLandscapeInlineBadge();
				} catch (_) {}
				return;
			}
			const twisterNode = Array.from(nodes).find(n => (n.getAttribute('href') || '').toLowerCase().includes('twister'));
			if (!twisterNode) return;

			function fillShineRays(sparksEl, count = 14) {
				// Replace with many rays (more intense shine)
				sparksEl.innerHTML = '';
				// Full 360° ring of rays around the set
				const start = -180;
				const step = 360 / Math.max(1, count); // avoid duplicating -180/180
				let topBoost = false;
				try {
					const iwDesk = mskViewportSize().w || 0;
					const desktopFine = !!(
						window.matchMedia &&
						window.matchMedia('(hover: hover)').matches &&
						window.matchMedia('(pointer: fine)').matches
					);
					topBoost =
						desktopFine &&
						iwDesk >= 1025 &&
						!mskIsProjectsTabletLandscapeViewport() &&
						!mskIsProjectsShortLandscapeViewport();
				} catch (_) {}
				for (let i = 0; i < count; i++) {
					const s = document.createElement('span');
					s.className = 'spark';
					const rot = start + (step * i);
					const delay = (i % 10) * 0.06;
					const w = (i % 3 === 0) ? 4 : 3;
					// Perfect round ring: ALL rays start from the same radius.
					let r = 40;
					let h = 54;
					let oy = 0;
					// Every second ray is half as long (but starts at the same ring)
					if (i % 2 === 1) h = Math.round(h * 0.5);
					if (topBoost) {
						// 0deg = up, ±180 = down. Sides stay as-is.
						let a = ((rot % 360) + 360) % 360;
						if (a > 180) a -= 360;
						const fromUp = Math.abs(a);
						if (fromUp <= 55) h = Math.round(54 * 1.62);
						else if (fromUp <= 95) h = Math.round(Math.max(h, 40) * 1.28);
						else if (fromUp >= 100) {
							const t = Math.min(1, (fromUp - 100) / 80);
							r = Math.round(44 + t * 12);
							oy = Math.round(3 + t * 5);
							if (fromUp >= 145) h = Math.round(54 * 1.32);
							else h = Math.round(Math.max(h, 36) * 1.16);
						}
					}
					s.style.setProperty('--rot', `${rot}deg`);
					s.style.setProperty('--d', `${delay}s`);
					s.style.setProperty('--w', `${w}px`);
					s.style.setProperty('--r', `${r}px`);
					s.style.setProperty('--h', `${h}px`);
					if (oy) s.style.setProperty('--oy', `${oy}px`);
					sparksEl.appendChild(s);
				}
			}

			let badge = container.querySelector('.dandd-badge:not(.dandd-badge--inline)');
			if (!badge) {
				badge = document.createElement('div');
				badge.className = 'dandd-badge';

				const logo = document.createElement('img');
				logo.className = 'dandd-logo';
				logo.alt = "D&AD";
				// Always ensure we use the newest logo file (fallback to the alternative filename if needed)
				logo.src = "assets/D&AD LOGO.webp";
				logo.onerror = () => {
					logo.onerror = null;
					logo.src = "assets/D&AD logo.webp";
				};

				const winner = document.createElement('img');
				winner.className = 'dandd-winner';
				winner.alt = 'D&AD VINDER';
				winner.src = 'assets/D&AD VINDER.webp';

				const sparks = document.createElement('div');
				sparks.className = 'dandd-sparks';
				fillShineRays(sparks, 14);

				badge.appendChild(logo);
				badge.appendChild(sparks);
				badge.appendChild(winner);
				container.appendChild(badge);
			} else {
				// Keep logo source up to date if assets were swapped
				const logo = badge.querySelector('.dandd-logo');
				if (logo) {
					logo.src = "assets/D&AD LOGO.webp";
					logo.onerror = () => {
						logo.onerror = null;
						logo.src = "assets/D&AD logo.webp";
					};
				}
				// Ensure sparks layer exists
				let sparks = badge.querySelector('.dandd-sparks');
				if (!sparks) {
					sparks = document.createElement('div');
					sparks.className = 'dandd-sparks';
					const logoEl = badge.querySelector('.dandd-logo');
					if (logoEl && logoEl.nextSibling) badge.insertBefore(sparks, logoEl.nextSibling);
					else badge.appendChild(sparks);
				}
				// Always rebuild to match "more rays"
				fillShineRays(sparks, 14);
				// Replace old text (if present) with the winner asset
				badge.querySelectorAll('.dandd-text').forEach(el => el.remove());
				let winner = badge.querySelector('.dandd-winner');
				if (!winner) {
					winner = document.createElement('img');
					winner.className = 'dandd-winner';
					winner.alt = 'D&AD VINDER';
					badge.appendChild(winner);
				}
				winner.src = 'assets/D&AD VINDER.webp';
			}

			const containerRect = container.getBoundingClientRect();
			const r = twisterNode.getBoundingClientRect();
			const tabletLs = !!mskIsProjectsTabletLandscapeViewport();
			const phoneLs = !!mskIsProjectsPhoneLandscapeViewport();
			const top =
				(r.top - containerRect.top) +
				(r.height / 2) +
				(tabletLs ? 32 : phoneLs ? 18 : 46);
			let left = (r.right - containerRect.left) + (tabletLs ? 34 : phoneLs ? 10 : 14 + 70);
			/* Telefon LS: hold D&AD inde i viewport så pilen til Twister er synlig */
			if (phoneLs) {
				const maxLeft = containerRect.width - 88;
				if (left > maxLeft) left = Math.max(8, maxLeft);
			}

			badge.style.left = `${left}px`;
			badge.style.top = `${top}px`;
			badge.style.transform = 'translateY(-50%) rotate(-2deg)';
		}

		// Charcoal rays (like TWISTER rays, but dark pencil/charcoal vibe)
		function fillCharcoalRays(sparksEl, count = 14, opts = {}) {
			if (!sparksEl) return;
			sparksEl.innerHTML = '';
			const ringR = Number.isFinite(opts.r) ? opts.r : 48;
			const baseH = Number.isFinite(opts.h) ? opts.h : 72;
			const start = -180;
			const step = 360 / Math.max(1, count);
			for (let i = 0; i < count; i++) {
				const s = document.createElement('span');
				s.className = 'spark';
				const rot = start + (step * i);
				const delay = (i % 10) * 0.06;
				const w = (i % 3 === 0) ? 4 : 3;
				const r = ringR;
				let h = baseH;
				if (i % 2 === 1) h = Math.round(h * 0.5);
				s.style.setProperty('--rot', `${rot}deg`);
				s.style.setProperty('--d', `${delay}s`);
				s.style.setProperty('--w', `${w}px`);
				s.style.setProperty('--r', `${r}px`);
				s.style.setProperty('--h', `${h}px`);
				sparksEl.appendChild(s);
			}
		}

		// Place the line asset between TWISTER and the D&AD badge (more reliable than SVG <image>)
		function createAndPositionTwisterDandDLine() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			if (container.classList.contains('projects-mindmap--portrait') || mskIsProjectsPortraitGridDocumentMode()) return;
			if (
				!mskIsProjectsTabletLandscapeViewport() &&
				(mskIsProjectsPhoneLandscapeViewport() || mskIsProjectsShortLandscapeViewport())
			) {
				return;
			}
			const twisterNode = Array.from(nodes).find(n => (n.getAttribute('href') || '').toLowerCase().includes('twister'));
			const badge = container.querySelector('.dandd-badge:not(.dandd-badge--inline)');
			if (!twisterNode || !badge) return;

			let line = container.querySelector('.twister-dandd-line');
			if (!line) {
				line = document.createElement('img');
				line.className = 'twister-dandd-line';
				line.alt = '';
				line.src = encodeURI("assets/linje mellem  twister og  D&AD.webp");
				container.appendChild(line);
			}
			applyMindmapLineImgBaseStyles(line);

			const containerRect = container.getBoundingClientRect();
			const twRect = twisterNode.getBoundingClientRect();
			const badgeRect = badge.getBoundingClientRect();

			const tabletLs = !!mskIsProjectsTabletLandscapeViewport();
			const startX = (twRect.right - containerRect.left);
			const startY = (twRect.top - containerRect.top) + (twRect.height / 2) + (tabletLs ? 6 : 0);
			const endX = (badgeRect.left - containerRect.left);
			const endY = (badgeRect.top - containerRect.top) + (badgeRect.height / 2);

			const dx = endX - startX;
			const dy = endY - startY;
			const dist = Math.sqrt(dx * dx + dy * dy) || 1;

			const gapStart = tabletLs ? 0 : -28;
			const gapEnd = tabletLs ? -22 : -28;
			const sX = startX + (dx / dist) * gapStart;
			const sY = startY + (dy / dist) * gapStart;
			const eX = endX - (dx / dist) * gapEnd;
			const eY = endY - (dy / dist) * gapEnd;

			const angle = (Math.atan2(eY - sY, eX - sX) * 180 / Math.PI) + (tabletLs ? 5 : 6);
			const lineLength = Math.sqrt((eX - sX) ** 2 + (eY - sY) ** 2);

			let lineHeightPx = tabletLs ? 92 : 115;

			line.style.left = `${sX}px`;
			line.style.top = `${sY}px`;
			line.style.width = `${lineLength}px`;
			line.style.height = `${lineHeightPx}px`;
			line.style.transformOrigin = '0 50%';
			line.style.transform = `translateY(-50%) rotate(${angle}deg)`;
		}

		// Place mirrored line asset on the LEFT side of REPOP BY DEPOP
		function createAndPositionRepopKravlingLine() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			if (container.classList.contains('projects-mindmap--portrait') || mskIsProjectsPortraitGridDocumentMode()) return;
			/* Telefon LS: ingen connector — Kravling sidder inline i REPOP */
			if (
				!mskIsProjectsTabletLandscapeViewport() &&
				(mskIsProjectsPhoneLandscapeViewport() || mskIsProjectsShortLandscapeViewport())
			) {
				const existing = container.querySelector('.repop-kravling-line');
				if (existing) {
					existing.style.setProperty('display', 'none', 'important');
					existing.style.setProperty('visibility', 'hidden', 'important');
					existing.style.setProperty('opacity', '0', 'important');
				}
				return;
			}
			const repopNode = Array.from(nodes).find(n => (n.getAttribute('href') || '').toLowerCase().includes('repop'));
			if (!repopNode) return;

			let line = container.querySelector('.repop-kravling-line');
			if (!line) {
				line = document.createElement('img');
				line.className = 'repop-kravling-line';
				line.alt = '';
				line.src = `assets/${encodeURIComponent("linje fra repop til kravling.webp")}`;
				container.appendChild(line);
			}
			applyMindmapLineImgBaseStyles(line);

			const containerRect = container.getBoundingClientRect();
			const r = repopNode.getBoundingClientRect();
			const titleImg = repopNode.querySelector('.project-node__title-img--repop');
			const titleRect = titleImg ? titleImg.getBoundingClientRect() : r;
			const tabletLs = !!mskIsProjectsTabletLandscapeViewport();
			const phoneLs = !!mskIsProjectsPhoneLandscapeViewport();
			/* Telefon LS: scale() på container — skærm-delta → lokal */
			let fit = 1;
			try {
				if (phoneLs) {
					const v = parseFloat(getComputedStyle(container).getPropertyValue('--projectsLandscapeFit') || '');
					if (Number.isFinite(v) && v >= 0.25 && v <= 1) fit = v;
				}
			} catch (_) {}
			const toLocal = (d) => (phoneLs ? d / fit : d);
			/* Pilens højre kant skal møde venstre kant af REPOP-teksten (ikke hele fanen) */
			let anchorLeft = toLocal(titleRect.left - containerRect.left);

			const ovalLeft = toLocal(r.left - containerRect.left);
			const width = tabletLs ? 82 : phoneLs ? 72 : 138;
			const height = tabletLs ? 50 : phoneLs ? 44 : 80;
			const tipOverlapPx = tabletLs ? 22 : phoneLs ? 10 : 4;
			let shiftRightPx = tabletLs ? 0 : phoneLs ? 4 : 76;
			let left = tabletLs
				? ovalLeft - width + tipOverlapPx
				: anchorLeft - width + tipOverlapPx + shiftRightPx;
			/* Telefon LS: pil skal sidde lige venstre for REPOP — ikke flyde midt/over Byens */
			if (phoneLs) {
				const minLeft = 4;
				const maxLeft = Math.max(minLeft, ovalLeft - width + tipOverlapPx);
				left = Math.min(maxLeft, Math.max(minLeft, left));
			}

			const top = tabletLs
				? toLocal(r.top - containerRect.top) + (r.height / 2) / (phoneLs ? fit : 1) + 6
				: toLocal(r.top - containerRect.top) + toLocal(r.height / 2) + (phoneLs ? 2 : 12);

			line.style.width = `${width}px`;
			line.style.height = `${height}px`;
			line.style.left = `${left}px`;
			line.style.top = `${top}px`;
			// Mirror it horizontally
			line.style.transformOrigin = '50% 50%';
			line.style.transform = 'translateY(-50%) scaleX(-1)';
		}

		// Kravlinprisen "stars" (small burst animation)
		function fillKravlingStars(sparksEl, count = 12) {
			if (!sparksEl) return;
			sparksEl.innerHTML = '';
			for (let i = 0; i < count; i++) {
				const star = document.createElement('img');
				star.className = 'kravling-star';
				star.alt = '';
				star.draggable = false;
				star.src = `assets/${encodeURIComponent("stjerne til animation.webp")}`;

				// Elliptical ring (wider horizontally)
				const theta = (i * (Math.PI * 2)) / count;
				const delay = (i * 0.06).toFixed(2);
				// Different rotations per star (deterministic jitter so it stays stable)
				const baseRot = (i * (360 / count)) + ((i % 2 === 0) ? 12 : -10);
				const jitter = (((i * 37) % 50) - 25); // -25..+24 deg
				const rot = baseRot + jitter;

				const rxBase = 88; // horizontal radius (wider)
				const ryBase = 42; // vertical radius (slightly bigger top+bottom)
				const radiusMult = (i % 2 === 0) ? 1 : 0.86; // alternate distance

				const x = Math.cos(theta) * rxBase * radiusMult;
				let y = Math.sin(theta) * ryBase * radiusMult;
				// Make the ellipse slightly bigger in the bottom half (extend downward only)
				if (y > 0) y *= 1.22;

				// Bigger stars (slightly bigger overall, and a touch bigger in the bottom half)
				let size = (i % 3 === 0) ? 28 : (i % 3 === 1) ? 26 : 27;
				if (y > 0) size += 2; // bottom half (downwards) a bit bigger

				// Half of them should be 2/3 size (every second star)
				if (i % 2 === 1) size = Math.round(size * (2 / 3));

				star.style.left = `calc(50% + ${x.toFixed(1)}px)`;
				star.style.top = `calc(50% + ${y.toFixed(1)}px)`;
				star.style.setProperty('--rot', `${rot}deg`);
				star.style.setProperty('--d', `${delay}s`);
				star.style.setProperty('--s', `${size}px`);

				sparksEl.appendChild(star);
			}
		}

		// Place "Kravlinprisen nomineret 2025" badge to the LEFT of the repop-arrow
		function createAndPositionKravlingNomineretBadge() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			if (container.classList.contains('projects-mindmap--portrait') || mskIsProjectsPortraitGridDocumentMode()) return;
			/* Telefon LS: badge bor inde i REPOP — ikke fritstående ved pilen */
			if (
				!mskIsProjectsTabletLandscapeViewport() &&
				(mskIsProjectsPhoneLandscapeViewport() || mskIsProjectsShortLandscapeViewport())
			) {
				try {
					mskEnsureKravlingPhoneLandscapeInlineBadge();
				} catch (_) {}
				return;
			}
			const arrow = container.querySelector('.repop-kravling-line');
			if (!arrow) return;

			let badge = container.querySelector('.kravling-nomineret-badge');
			// If an old IMG exists, replace it with a text badge
			if (badge && badge.tagName && badge.tagName.toLowerCase() === 'img') {
				badge.remove();
				badge = null;
			}
			if (!badge) {
				badge = document.createElement('div');
				badge.className = 'kravling-nomineret-badge';
				badge.innerHTML = `
					<div class="kravling-line1">KRAVLINGPRISEN</div>
					<div class="kravling-line2">NOMINERET</div>
					<div class="kravling-line3">2025</div>
				`;
				container.appendChild(badge);
			}

			// Ensure stars layer exists (for hover over REPOP)
			let sparks = badge.querySelector('.kravling-sparks');
			if (!sparks) {
				sparks = document.createElement('div');
				sparks.className = 'kravling-sparks';
				badge.appendChild(sparks);
			}
			fillKravlingStars(sparks, 12);

			const containerRect = container.getBoundingClientRect();
			const a = arrow.getBoundingClientRect();
			const tabletLs = !!mskIsProjectsTabletLandscapeViewport();
			const phoneLs = !!mskIsProjectsPhoneLandscapeViewport();
			let fit = 1;
			try {
				if (phoneLs) {
					const v = parseFloat(getComputedStyle(container).getPropertyValue('--projectsLandscapeFit') || '');
					if (Number.isFinite(v) && v >= 0.25 && v <= 1) fit = v;
				}
			} catch (_) {}
			const toLocal = (d) => (phoneLs ? d / fit : d);

			/* Telefon LS: badge tæt på pilen/REPOP, clamped inde i viewport */
			const width = phoneLs ? 108 : 160;
			const gap = tabletLs ? -30 : phoneLs ? 2 : 4;
			let left = toLocal(a.left - containerRect.left) - width - gap;
			let top = toLocal(a.top - containerRect.top) + toLocal(a.height / 2);
			if (phoneLs) {
				left = Math.max(4, Math.min(left, toLocal(containerRect.width) - width - 4));
				top = Math.max(28, Math.min(top, toLocal(containerRect.height) - 28));
			}

			badge.style.width = `${width}px`;
			badge.style.height = 'auto';
			badge.style.left = `${left}px`;
			badge.style.top = `${top}px`;
			badge.style.transform = tabletLs
				? 'translateY(-50%) translateX(8px) translateY(-14px) rotate(-2deg)'
				: phoneLs
					? 'translateY(-50%) translateX(2px) translateY(-4px) rotate(-2deg)'
					: 'translateY(-50%) translateX(22px) translateY(-12px) rotate(-2deg)';
		}

		// Place arrow asset just under KØ-BAJER
		function createAndPositionKobajerArrow() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			if (container.classList.contains('projects-mindmap--portrait') || mskIsProjectsPortraitGridDocumentMode()) return;

			const kobajerNode = Array.from(nodes).find(n => {
				const href = (n.getAttribute('href') || '').toLowerCase();
				const text = (n.textContent || '').trim().toUpperCase();
				return href.includes('kobajer') || text.includes('KØ-BAJER');
			});
			if (!kobajerNode) return;

			let arrow = container.querySelector('.kobajer-arrow');
			if (!arrow) {
				arrow = document.createElement('img');
				arrow.className = 'kobajer-arrow';
				arrow.alt = '';
				arrow.draggable = false;
				container.appendChild(arrow);
			}
			applyKobajerArrowBaseStyles(arrow);
			// Always use the latest arrow asset file
			arrow.src = `assets/${encodeURIComponent('pil til kø bajer.webp')}`;
			// When navigating/re-initializing, the arrow image may not have dimensions yet.
			// Re-position the 2024 badge once the arrow has loaded.
			if (arrow.dataset.kobajerArrowBound !== '1') {
				arrow.dataset.kobajerArrowBound = '1';
				arrow.addEventListener('load', () => {
					// Reset retry counter and re-place the label once dimensions are known
					arrow.dataset.kravling2024Tries = '0';
					createAndPositionKobajerKravling2024Label();
				});
			}

			const containerRect = container.getBoundingClientRect();
			const r = kobajerNode.getBoundingClientRect();
			const phoneLs = !!mskIsProjectsPhoneLandscapeViewport();

			let width = 66;
			let arrowScaleY = 1.4;
			let arrowScaleX = 1;
			try {
				if (mskIsProjectsTabletLandscapeViewport()) {
					width = 66;
					arrowScaleY = 1.4;
					arrowScaleX = 1;
				} else if (phoneLs) {
					width = 44;
					arrowScaleY = 1.15;
					arrowScaleX = 1;
				}
			} catch (_) {}
			/* Telefon LS: pil + badge ind mod midten (højre/ned) — ikke ud over venstre/bund-kant */
			const gap = phoneLs ? -18 : -35;
			let left = phoneLs
				? (r.left - containerRect.left) + (r.width * 0.42)
				: (r.left - containerRect.left) + (r.width / 2) - (width / 2) - 42;
			let top = (r.bottom - containerRect.top) + gap;
			if (phoneLs) {
				left = Math.max(8, Math.min(left, containerRect.width - width - 8));
				top = Math.max(8, Math.min(top, containerRect.height - 56));
			}

			arrow.style.setProperty('width', `${width}px`, 'important');
			arrow.style.setProperty('height', 'auto', 'important');
			arrow.style.setProperty('max-width', 'none', 'important');
			arrow.style.setProperty('max-height', 'none', 'important');
			arrow.style.setProperty('object-fit', 'contain', 'important');
			arrow.style.left = `${left}px`;
			arrow.style.top = `${top}px`;
			// Point down, and make it thicker without making it longer
			arrow.style.transformOrigin = '50% 50%';
			arrow.style.transform = `rotate(${phoneLs ? 130 : 115}deg) scale(${arrowScaleX}, ${arrowScaleY})`;

			// Position the "Kravlingprisen nomineret 2024" label under the arrow tip
			createAndPositionKobajerKravling2024Label();

			// If the image is cached, 'load' may not fire after we attach listeners.
			// Ensure we attempt a position pass once the browser has a chance to compute layout.
			window.setTimeout(createAndPositionKobajerKravling2024Label, 0);
		}

		// Repeat "Kravlingprisen nomineret" with 2024 under the arrow point
		function createAndPositionKobajerKravling2024Label() {
			const container = document.querySelector('.brainstorm-container');
			if (!container) return;
			/* Phone LS: Kravling bor inline under Købajer — undgå left/top der skubber den skråt */
			try {
				if (mskIsProjectsPhoneLandscapeViewport()) return;
			} catch (_) {}
			const arrow = container.querySelector('.kobajer-arrow');

			let badge = container.querySelector('.kobajer-kravling-2024-badge:not(.kobajer-kravling-2024-badge--inline)');
			if (!badge) {
				badge = document.createElement('div');
				badge.className = 'kobajer-kravling-2024-badge';
				badge.innerHTML = `
					<div class="kobajer-kravling-2024-text">
						<div class="kravling-line1">KRAVLINGPRISEN</div>
						<div class="kravling-line2">NOMINERET</div>
						<div class="kravling-line3">2024</div>
					</div>
				`;
				container.appendChild(badge);
			}

			// Always keep it in the DOM (never "disappear"), even if we still need to re-position.
			badge.style.display = 'block';

			// If the arrow element isn't present yet, keep the badge visible in a safe fallback spot,
			// and retry shortly until the arrow exists.
			if (!arrow) {
				// Keep last known good coordinates if we have them
				if (badge.dataset.lastLeft && badge.dataset.lastTop) {
					badge.style.left = badge.dataset.lastLeft;
					badge.style.top = badge.dataset.lastTop;
					badge.style.transform = badge.dataset.lastTransform || 'translateX(-50%) rotate(-2deg)';
				} else {
					// Fallback: place roughly under the KØ-BAJER node so it's visible immediately.
					const kobajerNode = Array.from(document.querySelectorAll('.project-node')).find(n => {
						const href = (n.getAttribute('href') || '').toLowerCase();
						const text = (n.textContent || '').trim().toUpperCase();
						return href.includes('kobajer') || text.includes('KØ-BAJER');
					});
					if (kobajerNode) {
						const containerRect = container.getBoundingClientRect();
						const nr = kobajerNode.getBoundingClientRect();
						const x = (nr.left - containerRect.left) + (nr.width / 2);
						const y = (nr.bottom - containerRect.top);
						badge.style.left = `${x - 18}px`;
						badge.style.top = `${y - 20}px`;
						badge.style.transform = 'translateX(-50%) rotate(-2deg)';
					}
				}

				const tries = Number(badge.dataset.kravling2024Tries || '0');
				if (tries < 20) {
					badge.dataset.kravling2024Tries = String(tries + 1);
					window.setTimeout(createAndPositionKobajerKravling2024Label, 140);
				}
				return;
			}

			// If the arrow hasn't loaded yet, its rect can be 0 and the badge would be positioned wrong.
			// In that case: keep the badge, but retry positioning shortly.
			const arrowRectNow = arrow.getBoundingClientRect();
			if (!arrowRectNow.width || !arrowRectNow.height) {
				// Keep last good position while waiting
				if (badge.dataset.lastLeft && badge.dataset.lastTop) {
					badge.style.left = badge.dataset.lastLeft;
					badge.style.top = badge.dataset.lastTop;
					badge.style.transform = badge.dataset.lastTransform || 'translateX(-50%) rotate(-2deg)';
				}
				const tries = Number(arrow.dataset.kravling2024Tries || '0');
				if (tries < 16) {
					arrow.dataset.kravling2024Tries = String(tries + 1);
					window.setTimeout(createAndPositionKobajerKravling2024Label, 120);
				}
				return;
			}
			// If an older badge exists without the wrapper, wrap the lines so we can size rays to text.
			let textWrap = badge.querySelector('.kobajer-kravling-2024-text');
			if (!textWrap) {
				textWrap = document.createElement('div');
				textWrap.className = 'kobajer-kravling-2024-text';
				const lines = Array.from(badge.querySelectorAll('.kravling-line1, .kravling-line2, .kravling-line3'));
				lines.forEach(l => textWrap.appendChild(l));
				badge.insertBefore(textWrap, badge.firstChild);
			}

			// Ensure charcoal ray layer exists (for hover over KØ-BAJER)
			let sparks = badge.querySelector('.kobajer-kravling-2024-sparks');
			if (!sparks) {
				sparks = document.createElement('div');
				sparks.className = 'kobajer-kravling-2024-sparks';
				badge.appendChild(sparks);
			}

			const containerRect = container.getBoundingClientRect();
			const r = arrow.getBoundingClientRect();
			const phoneLs = !!mskIsProjectsPhoneLandscapeViewport();
			let fit = 1;
			try {
				if (phoneLs) {
					const v = parseFloat(getComputedStyle(container).getPropertyValue('--projectsLandscapeFit') || '');
					if (Number.isFinite(v) && v >= 0.25 && v <= 1) fit = v;
				}
			} catch (_) {}
			const toLocal = (d) => (phoneLs ? d / fit : d);

			// Arrow tip ≈ bottom-center of its visual bounding box
			let tipX = toLocal(r.left - containerRect.left) + toLocal(r.width / 2);
			let tipY = toLocal(r.bottom - containerRect.top);
			/* Telefon LS: badge lige under/højre for pil — hold inde så 2024 læses med Kø-bajer */
			if (phoneLs) {
				tipX = Math.max(70, Math.min(tipX + 12, toLocal(containerRect.width) - 70));
				tipY = Math.max(48, Math.min(tipY - 4, toLocal(containerRect.height) - 36));
			}

			badge.style.left = `${tipX - (phoneLs ? 8 : 28)}px`;
			badge.style.top = `${tipY - (phoneLs ? 6 : 22)}px`;
			badge.style.transform = 'translateX(-50%) rotate(-2deg)';
			badge.dataset.lastLeft = badge.style.left;
			badge.dataset.lastTop = badge.style.top;
			badge.dataset.lastTransform = badge.style.transform;

			// Size/center the animation *around the text* (not the whole badge).
			// This makes the ring hug the 3-line text block.
			const badgeRect = badge.getBoundingClientRect();
			const textRect = textWrap.getBoundingClientRect();
			const textCenterX = (textRect.left - badgeRect.left) + (textRect.width / 2);
			const textCenterY = (textRect.top - badgeRect.top) + (textRect.height / 2);

			// Padding around the text (tune feel here)
			const padX = 64; // base horizontal padding (ring is stretched via scaleX below)
			const padY = 40; // slightly bigger at the top (we bias upward below)
			const ringW = Math.max(120, textRect.width + padX);
			const ringH = Math.max(90, textRect.height + padY);

			sparks.style.left = `${textCenterX - 6}px`;
			// Bias slightly upward, but leave a tiny bit more bottom
			sparks.style.top = `${textCenterY - 7}px`;
			sparks.style.width = `${ringW}px`;
			sparks.style.height = `${ringH}px`;
			// Make the ring more horizontally long (ellipse)
			const scaleX = 1.65;
			const scaleY = 0.90;
			sparks.style.transform = `translate(-50%, -50%) scaleX(${scaleX}) scaleY(${scaleY})`;

			// Rebuild rays with radius based on the text ring size
			// Use height as the basis so scaleX turns it into an ellipse (wider without getting taller).
			const ringR = Math.max(26, (ringH / 2) - 10);
			const rayH = Math.max(46, Math.round(ringR * 1.25));
			fillCharcoalRays(sparks, 14, { r: ringR, h: rayH });
		}

		// Brainfarts hover: start/stop farting
		let isFarting = false;
		let fartResetTimeoutId = null;
		function startBrainFart() {
			if (!fartLayer) return;
			if (isFarting) return;
			isFarting = true;
			if (brain) brain.classList.add('is-farting');
			for (let i = 0; i < 4; i++) createFartClouds();
			if (fartResetTimeoutId) window.clearTimeout(fartResetTimeoutId);
			fartResetTimeoutId = window.setTimeout(() => {
				isFarting = false;
				if (brain) brain.classList.remove('is-farting');
				fartResetTimeoutId = null;
			}, 1500);
		}
		function stopBrainFart() {
			isFarting = false;
			if (fartResetTimeoutId) {
				window.clearTimeout(fartResetTimeoutId);
				fartResetTimeoutId = null;
			}
			if (brain) brain.classList.remove('is-farting');
			// Clear remaining puffs quickly
			if (fartLayer) fartLayer.querySelectorAll('.fart-cloud').forEach(el => el.remove());
		}

		// Create asset elements
		function createAssets() {
			console.log('Creating assets...');
			
			// Condom asset for Durex
			const condomAsset = document.createElement('img');
			condomAsset.src = 'assets/kondom asset.webp';
			condomAsset.className = 'condom-asset';
			condomAsset.style.cssText = `
				position: absolute;
				width: 135px;
				height: auto;
				top: -22%;
				left: 42%;
				opacity: 0;
				display: none;
				z-index: 10;
				transform: rotate(20deg);
			`;
			brain.appendChild(condomAsset);
			console.log('Condom asset created');

			// Korn asset for Byens Landhandel
			const kornAsset = document.createElement('img');
			kornAsset.src = 'assets/korn asset.webp';
			kornAsset.className = 'korn-asset';
			/* Placering + centrum: styles.css (.brain .korn-asset) — translate(-50%,-50%) + nudge så korn roterer om hjernen */
			kornAsset.style.cssText = `
				position: absolute;
				opacity: 0;
				display: none;
				z-index: 11;
			`;
			brain.appendChild(kornAsset);

			// Kasket asset for Repop
			const kasketAsset = document.createElement('img');
			kasketAsset.src = 'assets/Kasket asset.webp';
			kasketAsset.className = 'kasket-asset';
			kasketAsset.style.cssText = `
				position: absolute;
				width: 180px;
				height: 140px;
				top: 10%;
				left: 50%;
				transform: translate(-50%, -50%);
				opacity: 0;
				display: none;
				z-index: 10;
				object-fit: fill;
			`;
			brain.appendChild(kasketAsset);

			// Øldåse asset for Købajer
			const oldaseAsset = document.createElement('img');
			oldaseAsset.src = 'assets/øldåse asset.webp';
			oldaseAsset.className = 'oldase-asset';
			oldaseAsset.style.cssText = `
				position: absolute;
				width: 110px;
				height: auto;
				top: 55%;
				left: -35%;
				opacity: 0;
				display: none;
				z-index: 10;
			`;
			brain.appendChild(oldaseAsset);

			// Naturli' asset
			const naturliAsset = document.createElement('img');
			naturliAsset.src = 'assets/Naturli\' asset.webp';
			naturliAsset.className = 'naturli-asset';
			naturliAsset.style.cssText = `
				position: absolute;
				width: 115px;
				height: auto;
				top: -32%;
				right: -42%;
				opacity: 0;
				display: none;
				z-index: 10;
			`;
			brain.appendChild(naturliAsset);

			// Naturli' drops asset
			const dropsAsset = document.createElement('img');
			dropsAsset.src = 'asset drops naturlig.png';
			dropsAsset.className = 'naturli-drops-asset';
			dropsAsset.style.cssText = `
				position: absolute;
				width: 56px;
				height: auto;
				top: -38%;
				right: -27%;
				opacity: 0;
				display: none;
				z-index: 10;
			`;
			brain.appendChild(dropsAsset);

			// Twister asset
			const twisterAsset = document.createElement('img');
			twisterAsset.src = 'assets/Twister asset.webp';
			twisterAsset.className = 'twister-asset';
			twisterAsset.style.cssText = `
				position: absolute;
				width: 51px;
				height: auto;
				top: 62%;
				right: 27%;
				opacity: 0;
				display: none;
				z-index: 25;
			`;
			brain.appendChild(twisterAsset);

			// Unge mod UV asset
			const ungeModUvAsset = document.createElement('img');
			ungeModUvAsset.src = 'assets/Unge mod UV asset.webp';
			ungeModUvAsset.className = 'unge-mod-uv-asset';
			ungeModUvAsset.style.cssText = `
				position: absolute;
				width: 160px;
				height: auto;
				top: 55%;
				left: 78%;
				opacity: 0;
				display: none;
				z-index: 10;
			`;
			brain.appendChild(ungeModUvAsset);
		}

		// TWISTER hover: tongue "lick" animation (over -> under the icecream)
		let twisterTongueRafId = null;
		let twisterTonguePhase = 'over'; // 'over' | 'under' | 'pause'
		let twisterTonguePhaseStart = 0;
		let twisterTongueFirstRun = true;

		function mskProjectsTongueHoverAllowed() {
			// Tongue is desktop hover UX only — never on phone / coarse touch Projekter.
			try {
				if (typeof mskProjectsMindmapHoverVisualsEnabled === 'function') {
					return !!mskProjectsMindmapHoverVisualsEnabled();
				}
			} catch (err) { /* fall through */ }
			const html = document.documentElement;
			if (
				html.classList.contains('msk-projects-phone-portrait') ||
				html.classList.contains('msk-projects-phone-landscape') ||
				html.classList.contains('msk-projects-phone-aspect-ls') ||
				html.classList.contains('msk-projects-phone-aspect-pt')
			) {
				return false;
			}
			try {
				if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
					return false;
				}
			} catch (err2) { /* ignore */ }
			return true;
		}

		function createTwisterTongues() {
			if (!brain) return;
			// Phone / no-hover: do not mount tongue imgs at all
			if (!mskProjectsTongueHoverAllowed()) {
				brain.querySelectorAll('.brain-tongue').forEach((el) => {
					try { el.remove(); } catch (err) { /* ignore */ }
				});
				return;
			}
			const src = `assets/${encodeURIComponent('tunge til hjerne.webp')}`;

			// If already exists, just update src (so swapping assets works without reload)
			const existing = brain.querySelectorAll('.brain-tongue');
			if (existing && existing.length) {
				existing.forEach((el) => {
					if (el && el.tagName && el.tagName.toLowerCase() === 'img') el.src = src;
				});
				return;
			}

			const under = document.createElement('img');
			under.className = 'brain-tongue tongue-under';
			under.alt = '';
			under.draggable = false;
			under.src = src;
			under.setAttribute('aria-hidden', 'true');

			const over = document.createElement('img');
			over.className = 'brain-tongue tongue-over';
			over.alt = '';
			over.draggable = false;
			over.src = src;
			over.setAttribute('aria-hidden', 'true');

			// Under first, then over, so stacking is consistent
			brain.appendChild(under);
			brain.appendChild(over);
		}

		function startTwisterTongue() {
			if (!brain) return;
			if (!mskProjectsTongueHoverAllowed()) {
				stopTwisterTongue();
				createTwisterTongues(); // removes any leftover tongue nodes on phone
				return;
			}
			createTwisterTongues();

			const over = brain.querySelector('.brain-tongue.tongue-over');
			const under = brain.querySelector('.brain-tongue.tongue-under');
			if (!over || !under) return;

			// Cancel any running loop
			if (twisterTongueRafId) cancelAnimationFrame(twisterTongueRafId);
			twisterTongueRafId = null;

			// Show both (we'll animate one at a time)
			over.classList.add('is-visible');
			under.classList.add('is-visible');

			// Helpers
			function easeInOut(t) {
				// stronger ease-in-out (cubic)
				t = Math.max(0, Math.min(1, t));
				return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
			}

			const brainSvg = brain.querySelector('svg');
			const mouthPath = brain.querySelector('.brain-mouth');
			if (!brainSvg || !mouthPath) return;

			// reset state
			twisterTonguePhase = 'pause'; // start with a tiny delay before first lick
			twisterTonguePhaseStart = performance.now();
			twisterTongueFirstRun = true;

			const overDur = 1180;
			const underDur = 1180;
			const pauseDur = 680;
			const initialDelay = 180; // start a little later on hover

			const tick = (now) => {
				if (!brain || brain.dataset.twisterTongueActive !== '1') {
					twisterTongueRafId = null;
					return;
				}

				const svgRect = brainSvg.getBoundingClientRect();
				const brainRect = brain.getBoundingClientRect();

				// Build/refresh a hidden "track" path that matches the mouth exactly.
				let track = brainSvg.querySelector('.tongue-track');
				if (!track) {
					track = document.createElementNS('http://www.w3.org/2000/svg', 'path');
					track.classList.add('tongue-track');
					track.setAttribute('fill', 'none');
					track.setAttribute('stroke', 'none');
					brainSvg.appendChild(track);
				}
				const d = mouthPath.getAttribute('d') || '';
				track.setAttribute('d', d);

				let totalLen = 0;
				try {
					totalLen = track.getTotalLength();
				} catch {
					twisterTongueRafId = requestAnimationFrame(tick);
					return;
				}
				if (!Number.isFinite(totalLen) || totalLen <= 0) {
					twisterTongueRafId = requestAnimationFrame(tick);
					return;
				}

				const elapsed = now - twisterTonguePhaseStart;
				let activeEl = null;
				let t = 0;
				let baseUnder = 0;

				if (twisterTonguePhase === 'over') {
					activeEl = over;
					t = Math.min(1, elapsed / overDur);
					baseUnder = -7; // will be shaped by progress below
					if (t >= 1) { twisterTonguePhase = 'under'; twisterTonguePhaseStart = now; }
				} else if (twisterTonguePhase === 'under') {
					activeEl = under;
					t = Math.min(1, elapsed / underDur);
					baseUnder = -7; // will be shaped by progress below
					if (t >= 1) { twisterTonguePhase = 'pause'; twisterTonguePhaseStart = now; }
				} else {
					// pause
					activeEl = null;
					const curPause = twisterTongueFirstRun ? initialDelay : pauseDur;
					if (elapsed >= curPause) {
						twisterTonguePhase = 'over';
						twisterTonguePhaseStart = now;
						twisterTongueFirstRun = false;
					}
				}

				// Hide the non-active tongue while keeping it ready
				if (activeEl !== over) over.style.opacity = '0';
				if (activeEl !== under) under.style.opacity = '0';

				if (activeEl) {
					// Start a little later and end a tiny sooner within each pass
					const lead = 0.08; // 8% delay before showing/moving
					const tail = 0.06; // 6% cut at the end
					const tEff = Math.max(0, Math.min(1, (t - lead) / Math.max(0.001, (1 - lead - tail))));
					const tt = easeInOut(tEff);
					// Make the tongue sit slightly LOWER on the right side of the mouth.
					// Left start should stay where it is; right end was too high.
					// Over (L->R): -7 at left -> +11 at right, PLUS extra "down" only at the far right tip
					// Under (R->L): mirror that (extra "down" only at the start when it's at the far right)
					const tipBoost = 4 * Math.pow(tt, 4); // mostly affects the last ~20% near the right end
					const leftLift = -2 * Math.pow(1 - tt, 4); // slightly UP at the far left start
					// At the far right tip, lift it a touch (it was still a bit too low there)
					const rightLift = -1.6 * Math.pow(tt, 4);
					if (activeEl === over) baseUnder = -7 + (18 * tt) + tipBoost + leftLift + rightLift;
					else baseUnder = 11 - (18 * tt) + (4 * Math.pow(1 - tt, 4)) + (-2 * Math.pow(tt, 4)) + (-1.6 * Math.pow(1 - tt, 4));

					// Over: left->right, Under: right->left along the *actual path length*
					// Don't go as far left/right as before
					const startLen = totalLen * 0.12;
					const endLen = totalLen * 0.86;
					const len = (activeEl === over)
						? (startLen + (endLen - startLen) * tt)
						: (endLen - (endLen - startLen) * tt);

					const pt = track.getPointAtLength(len);
					const pt2 = track.getPointAtLength(Math.min(totalLen, len + 1));
					const dx = (pt2.x - pt.x) || 0.0001;
					const dy = (pt2.y - pt.y) || 0.0001;
					// angle of tangent
					const ang = Math.atan2(dy, dx);

					// normal (perpendicular) pointing downward (positive y)
					let nx = -dy;
					let ny = dx;
					const nLen = Math.hypot(nx, ny) || 1;
					nx /= nLen;
					ny /= nLen;
					// ensure it points downward
					if (ny < 0) { nx *= -1; ny *= -1; }

					// map SVG viewBox coords (0..100) into pixels
					const xPx = (pt.x / 100) * svgRect.width;
					const yPx = (pt.y / 100) * svgRect.height;

					// svg isn't guaranteed to start at (0,0) inside .brain (borders/positioning),
					// so convert SVG pixel coords -> .brain-local coords
					const xInBrain = xPx + (svgRect.left - brainRect.left);
					const yInBrain = yPx + (svgRect.top - brainRect.top);

					// offset just under the mouth line, following the curve
					const offX = nx * baseUnder;
					const offY = ny * baseUnder;

					activeEl.style.left = `${xInBrain + offX}px`;
					activeEl.style.top = `${yInBrain + offY}px`;

					// Rotate slightly with the mouth slope
					const rotDeg = (ang * 180 / Math.PI);

					// Start should use a fade-in only (no fade-out, no blur)
					const fadeIn = 0.12;
					const fadeOut = 0.12;
					let alpha = 1;
					if (t < lead) alpha = 0;
					else if (t > (1 - tail)) alpha = 0;
					else if (tEff < fadeIn) alpha = easeInOut(tEff / fadeIn);
					else if (tEff > (1 - fadeOut)) alpha = easeInOut((1 - tEff) / fadeOut);
					activeEl.style.opacity = String(alpha);
					activeEl.style.filter = `var(--tongueBaseFilter)`;

					// Anchor higher so the tongue sits up into the mouth line
					activeEl.style.transform = `translate(-50%, -40%) rotate(${rotDeg}deg) scale(1)`;
				}

				twisterTongueRafId = requestAnimationFrame(tick);
			};

			twisterTongueRafId = requestAnimationFrame(tick);
		}

		function stopTwisterTongue() {
			if (!brain) return;
			brain.dataset.twisterTongueActive = '0';
			if (twisterTongueRafId) cancelAnimationFrame(twisterTongueRafId);
			twisterTongueRafId = null;
			const over = brain.querySelector('.brain-tongue.tongue-over');
			const under = brain.querySelector('.brain-tongue.tongue-under');
			if (over) { over.classList.remove('is-visible'); over.style.opacity = ''; over.style.transform = ''; over.style.filter = ''; }
			if (under) { under.classList.remove('is-visible'); under.style.opacity = ''; under.style.transform = ''; under.style.filter = ''; }
		}

	/** iPad landskab: lodret Repop-streg — længere op i ring + længere ned mod hjernen. */
	function mskRepopIpadLandscapeLinePoints(containerRect, brainRect, ring, node, nodeRect) {
		const brainRadiusLine = Math.min(brainRect.width, brainRect.height) / 2;
		const centerX = brainRect.left - containerRect.left + brainRect.width / 2;
		const brainTop = brainRect.top - containerRect.top;
		const lineDownPx = Math.round(brainRadiusLine * 0.11);
		const brainStartY = brainTop + Math.round(brainRadiusLine * 0.44) + lineDownPx;
		let lineEndY = brainTop - Math.round(brainRadiusLine * 0.2) + lineDownPx;
		if (ring) {
			const ry = parseFloat(ring.getAttribute('y') || '0');
			const rh = parseFloat(ring.getAttribute('height') || '0');
			lineEndY = ry + rh * 0.22 + lineDownPx;
		} else if (node) {
			const repTitle = node.querySelector('.project-node__title-img--repop');
			const tr = repTitle ? repTitle.getBoundingClientRect() : nodeRect;
			lineEndY =
				tr.bottom - containerRect.top + Math.round(tr.height * 0.12) + lineDownPx;
		}
		return {
			brainStartX: centerX,
			brainStartY,
			lineEndX: centerX,
			lineEndY,
		};
	}

	/** iPad landskab: streg hjernen → Byens. Node-rect først (stabilt efter rotation); forlæng ind i boblen. */
	function mskByensIpadLandscapeLinePoints(containerRect, brainRect, ring, node, nodeRect) {
		const brainCx = brainRect.left - containerRect.left + brainRect.width / 2;
		const brainCy = brainRect.top - containerRect.top + brainRect.height / 2;
		const brainR = Math.min(brainRect.width, brainRect.height) / 2;

		let ringCx = brainCx - 120;
		let ringCy = brainCy - 140;
		let ringRx = 80;
		let ringRy = 50;
		// Node først: SVG-ring attrs kan være forkerte midt i portræt→landskab.
		if (node && nodeRect && nodeRect.width > 8) {
			ringCx = nodeRect.left - containerRect.left + nodeRect.width / 2;
			ringCy = nodeRect.top - containerRect.top + nodeRect.height / 2;
			ringRx = nodeRect.width / 2;
			ringRy = nodeRect.height / 2;
		} else if (ring) {
			const rx = parseFloat(ring.getAttribute('x') || '0');
			const ry = parseFloat(ring.getAttribute('y') || '0');
			const rw = parseFloat(ring.getAttribute('width') || '0');
			const rh = parseFloat(ring.getAttribute('height') || '0');
			ringCx = rx + rw / 2;
			ringCy = ry + rh / 2;
			ringRx = rw / 2;
			ringRy = rh / 2;
		}

		const dx = ringCx - brainCx;
		const dy = ringCy - brainCy;
		const dist = Math.sqrt(dx * dx + dy * dy) || 1;
		const ux = dx / dist;
		const uy = dy / dist;

		const brainStartX = brainCx + ux * (brainR * 0.42);
		const brainStartY = brainCy + uy * (brainR * 0.42);
		// Forbi centrum ind i boblen (samme idé som createConnectingLines desktop-wide).
		const intoBubble = Math.max(ringRx, ringRy) * 0.42;
		const lineEndX = ringCx + ux * intoBubble;
		const lineEndY = ringCy + uy * intoBubble;

		return { brainStartX, brainStartY, lineEndX, lineEndY };
	}

	/** iPad landskab: streg hjernen → BRAINFARTS. Node-rect først; forlæng ind i boblen. */
	function mskBrainfartsIpadLandscapeLinePoints(containerRect, brainRect, ring, node, nodeRect) {
		const brainCx = brainRect.left - containerRect.left + brainRect.width / 2;
		const brainCy = brainRect.top - containerRect.top + brainRect.height / 2;
		const brainR = Math.min(brainRect.width, brainRect.height) / 2;

		let ringCx = brainCx - 140;
		let ringCy = brainCy + 20;
		let ringRx = 90;
		let ringRy = 70;
		if (node && nodeRect && nodeRect.width > 8) {
			ringCx = nodeRect.left - containerRect.left + nodeRect.width / 2;
			ringCy = nodeRect.top - containerRect.top + nodeRect.height / 2;
			ringRx = nodeRect.width / 2;
			ringRy = nodeRect.height / 2;
		} else if (ring) {
			const rx = parseFloat(ring.getAttribute('x') || '0');
			const ry = parseFloat(ring.getAttribute('y') || '0');
			const rw = parseFloat(ring.getAttribute('width') || '0');
			const rh = parseFloat(ring.getAttribute('height') || '0');
			ringCx = rx + rw / 2;
			ringCy = ry + rh / 2;
			ringRx = rw / 2;
			ringRy = rh / 2;
		}

		const dx = ringCx - brainCx;
		const dy = ringCy - brainCy;
		const dist = Math.sqrt(dx * dx + dy * dy) || 1;
		const ux = dx / dist;
		const uy = dy / dist;

		const brainStartX = brainCx + ux * (brainR * 0.42);
		const brainStartY = brainCy + uy * (brainR * 0.42);
		const intoBubble = Math.max(ringRx, ringRy) * 0.48;
		const lineEndX = ringCx + ux * intoBubble;
		const lineEndY = ringCy + uy * intoBubble;

		return { brainStartX, brainStartY, lineEndX, lineEndY };
	}

	function mskSyncBrainfartsBrainLineIpadLandscape() {
		try {
			const container = document.querySelector('.brainstorm-container');
			if (!container || container.classList.contains('projects-mindmap--portrait')) return;
			if (!mskProjectsIpadLsDocIsLandscape()) return;
			const currentSvg = document.querySelector('.connecting-lines');
			if (!currentSvg) return;
			const line = currentSvg.querySelector('image.brainfarts-brain-line');
			const ring = currentSvg.querySelector('image.brainfarts-image');
			if (!line) return;
			if (mskProjectsIpadLsMindmapSpokeIsLocked(line)) return;

			const containerRect = container.getBoundingClientRect();
			const brain = container.querySelector('.brain');
			if (!brain) return;
			const brainRect = brain.getBoundingClientRect();
			const node = container.querySelector('a[href*="brainfarts"], .project-node[href*="brainfarts"]');
			const nodeRect = node ? node.getBoundingClientRect() : null;
			const pts = mskBrainfartsIpadLandscapeLinePoints(
				containerRect,
				brainRect,
				ring,
				node,
				nodeRect
			);

			const angle =
				(Math.atan2(pts.lineEndY - pts.brainStartY, pts.lineEndX - pts.brainStartX) * 180) /
				Math.PI;
			const lineLength = Math.sqrt(
				(pts.lineEndX - pts.brainStartX) ** 2 + (pts.lineEndY - pts.brainStartY) ** 2
			);
			const bfLineHpx = parseFloat(line.getAttribute('height') || '390');

			line.setAttribute('x', String(pts.brainStartX));
			line.setAttribute('y', String(pts.brainStartY - bfLineHpx / 2));
			line.setAttribute('width', String(Math.max(12, lineLength)));
			line.setAttribute(
				'transform',
				`rotate(${angle} ${pts.brainStartX} ${pts.brainStartY})`
			);
			// Lås kun når noden har reel størrelse — ellers kan en senere pass rette enden.
			if (nodeRect && nodeRect.width > 8) mskProjectsIpadLsLockMindmapSpoke(line);
		} catch (_) {}
	}

	function mskSyncByensBrainLineIpadLandscape() {
		try {
			const container = document.querySelector('.brainstorm-container');
			if (!container || container.classList.contains('projects-mindmap--portrait')) return;
			if (!mskProjectsIpadLsDocIsLandscape()) return;
			const currentSvg = document.querySelector('.connecting-lines');
			if (!currentSvg) return;
			const line = currentSvg.querySelector('image.byens-brain-line');
			const ring = currentSvg.querySelector('image.byens-landhandel-image');
			if (!line) return;
			if (mskProjectsIpadLsMindmapSpokeIsLocked(line)) return;

			const containerRect = container.getBoundingClientRect();
			const brain = container.querySelector('.brain');
			if (!brain) return;
			const brainRect = brain.getBoundingClientRect();
			const node = container.querySelector('a[href*="byens-landhandel"], .project-node[href*="byens-landhandel"]');
			const nodeRect = node ? node.getBoundingClientRect() : null;
			const pts = mskByensIpadLandscapeLinePoints(
				containerRect,
				brainRect,
				ring,
				node,
				nodeRect
			);

			const angle =
				(Math.atan2(pts.lineEndY - pts.brainStartY, pts.lineEndX - pts.brainStartX) * 180) /
				Math.PI;
			const lineLength = Math.sqrt(
				(pts.lineEndX - pts.brainStartX) ** 2 + (pts.lineEndY - pts.brainStartY) ** 2
			);
			const byensLineHpx = parseFloat(line.getAttribute('height') || '400');

			line.setAttribute('x', String(pts.brainStartX));
			line.setAttribute('y', String(pts.brainStartY - byensLineHpx / 2));
			line.setAttribute('width', String(Math.max(12, lineLength)));
			line.setAttribute(
				'transform',
				`rotate(${angle} ${pts.brainStartX} ${pts.brainStartY})`
			);
			if (nodeRect && nodeRect.width > 8) mskProjectsIpadLsLockMindmapSpoke(line);
		} catch (_) {}
	}

	/** iPad landskab: Repop-streg tegnes før ring — forlæng efter createHandDrawnFrames. */
	function mskSyncRepopBrainLineIpadLandscape() {
		try {
			const container = document.querySelector('.brainstorm-container');
			if (!container || container.classList.contains('projects-mindmap--portrait')) return;
			if (!mskProjectsIpadLsDocIsLandscape()) return;
			const currentSvg = document.querySelector('.connecting-lines');
			if (!currentSvg) return;
			const line = currentSvg.querySelector('image.repop-brain-line');
			const ring = currentSvg.querySelector('image.repop-image');
			if (!line || !ring) return;
			if (mskProjectsIpadLsMindmapSpokeIsLocked(line)) return;

			const containerRect = container.getBoundingClientRect();
			const brain = container.querySelector('.brain');
			if (!brain) return;
			const brainRect = brain.getBoundingClientRect();
			const pts = mskRepopIpadLandscapeLinePoints(
				containerRect,
				brainRect,
				ring,
				null,
				null
			);

			const angle =
				(Math.atan2(pts.lineEndY - pts.brainStartY, pts.lineEndX - pts.brainStartX) *
					180) /
				Math.PI;
			const lineLength = Math.sqrt(
				(pts.lineEndX - pts.brainStartX) ** 2 + (pts.lineEndY - pts.brainStartY) ** 2
			);
			const repopLineHpx = parseFloat(line.getAttribute('height') || '332');

			line.setAttribute('x', String(pts.brainStartX));
			line.setAttribute('y', String(pts.brainStartY - repopLineHpx / 2));
			line.setAttribute('width', String(Math.max(12, lineLength)));
			line.setAttribute(
				'transform',
				`rotate(${angle} ${pts.brainStartX} ${pts.brainStartY})`
			);
			mskProjectsIpadLsLockMindmapSpoke(line);
		} catch (_) {}
	}

	/**
	 * Phone/tablet portræt: HTML-ringe FØRST, derefter streger.
	 * Twister+Købajer under hjernen bruger ring-top som anker — tegnes linjer før ringe,
	 * bliver de to streger forkerte (og freeze efter LS→PT låser dem).
	 */
	function mskPaintProjectsMindmapLinesAndFrames(redrawOpts) {
		const opts = redrawOpts || { force: true };
		let portraitHtmlRings = false;
		try {
			portraitHtmlRings = !!mskShouldUsePortraitHtmlRings();
		} catch (_) {}
		if (portraitHtmlRings) {
			createHandDrawnFrames(opts);
			createConnectingLines(opts);
		} else {
			createConnectingLines(opts);
			createHandDrawnFrames(opts);
		}
	}

	// Create connecting lines from brain to nodes
	function createConnectingLines(options) {
		const forceRedraw = !!(options && options.force);
		console.log('Creating connecting lines...');
		
		// Get fresh references to elements
		const currentSvg = document.querySelector('.connecting-lines');
		const currentBrain = document.querySelector('.brain');
		const currentNodes = document.querySelectorAll('.project-node');
		
		console.log('SVG element:', currentSvg);
		console.log('Brain element:', currentBrain);
		console.log('Nodes found:', currentNodes.length);
		
		if (!currentSvg || !currentBrain || !currentNodes.length) {
			console.log('Missing elements for line creation');
			return;
		}

		if (mskProjectsIpadLsKeepDrawnSpokes()) return;

		if (!forceRedraw && currentSvg.dataset.mskDynamicGraphicsBuilt === '1') return;

		const container = document.querySelector('.brainstorm-container');
		mskEnsureProjectsPortraitSvgBox();
		mskProjectsSyncLayoutBeforePaint();
		if (container && mskIsProjectsPortraitGridDocumentMode()) {
			try {
				container.classList.add('projects-mindmap--portrait');
			} catch (_) {}
		}

		// Remove ONLY dynamic lines/paths we previously created and redraw them.
		// This preserves any static SVG lines in `projects.html` (e.g. NATURLI) and avoids double-stacking.
		// Byens/Brainfarts-lås gælder KUN mens vi stadig er i tablet-landskab — ellers reststreger i portræt.
		const keepLockedLeftSpokes = !!mskProjectsIpadLsDocIsLandscape();
		currentSvg.querySelectorAll('.dynamic-mindmap-line').forEach((el) => {
			try {
				if (
					keepLockedLeftSpokes &&
					(el.classList.contains('byens-brain-line') ||
						el.classList.contains('brainfarts-brain-line')) &&
					mskProjectsIpadLsMindmapSpokeIsLocked(el)
				) {
					return;
				}
			} catch (_) {}
			el.remove();
		});
		// Note: circles/frames are handled separately by createHandDrawnFrames()
		
		// Note: All existing lines are cleared above, so we start with a clean slate
		
		const brainRect = currentBrain.getBoundingClientRect();
		const containerRect = container.getBoundingClientRect();

		// Note: The TWISTER↔D&AD line is handled as a normal positioned <img> for reliability.
		
		// Brain center in SVG user space (container may use CSS transform in phone landscape)
		const brainCenterSvg = svgCenterFromRect(currentSvg, brainRect, containerRect);
		const centerX = brainCenterSvg.x;
		const centerY = brainCenterSvg.y;
		
		// Calculate brain radius to create gap
		const brainRadius = Math.min(brainRect.width, brainRect.height) / 2;
		const gapDistance = brainRadius * 1.0; // 100% of brain radius as gap - balanced gap
		/* Linjer under hjernen (TWISTER, KØ-BAJER, BRAINFARTS, KØ→Byens): lidt kortere */
		const underBrainLineLenMul = 0.77;
		/* Hjernen ↔ cirkler: alle segmenter lidt kortere (tykkelse uændret) */
		const mindmapLineLenMul = 0.92;

		let desktopProjectsWide = false;
		let ipadLandscapeLines = false;
		/* Byens/Brainfarts: behold landskab-punkter selv når øvrige eger følger desktop-wide. */
		let ipadLsLeftSpokePoints = false;
		try {
			const iw = mskProjectsLayoutViewportBox().w || 0;
			desktopProjectsWide = iw >= 1025 && !mskIsProjectsShortLandscapeViewport();
			ipadLandscapeLines =
				!!mskIsProjectsTabletLandscapeViewport() &&
				!container.classList.contains('projects-mindmap--portrait');
			ipadLsLeftSpokePoints = !!(
				ipadLandscapeLines || mskProjectsIpadLsDocIsLandscape()
			);
			/* Tablet landskab: samme eger som computer (ikke korte/klemme-linjer) */
			if (ipadLandscapeLines) {
				desktopProjectsWide = true;
				ipadLandscapeLines = false;
			}
		} catch (_) {}
		/* Desktop: 0.77 efterlader synligt hul til venstre — næsten fuld længde ud til cirkler */
		const spokeLenMul = desktopProjectsWide ? 0.99 : underBrainLineLenMul;

		/* Kort landscape: tykkelse < 1 — stadig tydelig ift. bobler */
		const lineThicknessMul = mskIsProjectsShortLandscapeViewport() ? 0.55 : 1;
		const lineH = (base) => Math.max(12, Math.round(Number(base) * lineThicknessMul));

		// Portrait mobile: 4 streger hjerte→Durex/Unge/Twister/Kø + 4 cirkel→cirkel (Rep↔Dur …); ikke 8 radiale fra desktop-gren.
		try {
			const iwVp = mskViewportSize().w || 0;
			const ihVp = mskViewportSize().h || 0;
			const lvLine = mskProjectsLayoutViewportBox();
			const iwLv = lvLine.w;
			const ihLv = lvLine.h;
			const cwLine = container
				? Math.round(Math.max(1, container.clientWidth || container.getBoundingClientRect().width))
				: 0;
			/* Samme logik som positionNodesPerfectCircle / usePortraitSketchGrid — ellers ellipse-noder + radiale streger */
			const isPortraitMindmap =
				!!(container && container.classList && container.classList.contains('projects-mindmap--portrait'));
			let portraitOrientationChain = false;
			try {
				portraitOrientationChain = !!(window.matchMedia && window.matchMedia('(orientation: portrait)').matches);
			} catch (_) {
				portraitOrientationChain = false;
			}
			/* Når matchMedia siger landscape men layout-viewport er portræt (DevTools/Safari), ellers 8 radiale streger. */
			if (
				!portraitOrientationChain &&
				ihLv >= iwLv &&
				!mskIsProjectsTabletLandscapeViewport() &&
				!document.documentElement.classList.contains('msk-projects-ipad-landscape')
			) {
				portraitOrientationChain = true;
			}
			let phonePortraitMediaChain = false;
			try {
				phonePortraitMediaChain = !!(
					window.matchMedia &&
					window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches
				);
			} catch (_) {}
			const tabletPortraitProjectsChain =
				!!(
					document.body &&
					document.body.classList.contains('projects-page') &&
					mskIsProjectsTabletPortraitViewport()
				);
			const phonePortraitProjectsChain =
				!!(
					document.body &&
					document.body.classList.contains('projects-page') &&
					mskIsProjectsPhonePortraitViewport()
				);
			const portraitSketchLikeGrid =
				document.body &&
				document.body.classList.contains('projects-page') &&
				!mskIsProjectsTabletLandscapeViewport() &&
				!mskIsProjectsShortLandscapeViewport() &&
				(isPortraitMindmap ||
					mskIsProjectsPortraitGridDocumentMode() ||
					mskIsProjectsPortraitSketchGridViewport() ||
					(portraitOrientationChain &&
						(phonePortraitMediaChain ||
							cwLine <= 640 ||
							tabletPortraitProjectsChain ||
							phonePortraitProjectsChain)));
			let isMobileProjects =
				isPortraitMindmap ||
				portraitSketchLikeGrid ||
				(iwVp > 0 && ihVp > 0 && iwVp <= 640 && ihVp >= iwVp);
			/* Kort landscape: slå portrait-kæde fra — ikke når vi allerede er i portræt-skitse (klasse eller samme MQ som grid). */
			try {
				if (
					mskIsProjectsShortLandscapeViewport() &&
					ihLv < iwLv &&
					!isPortraitMindmap &&
					!portraitSketchLikeGrid
				) {
					isMobileProjects = false;
				}
			} catch (_) {}
			try {
				if (mskIsProjectsPhonePortraitViewport() || mskIsProjectsTabletPortraitViewport()) {
					isMobileProjects = true;
				}
			} catch (_) {}
			if (mskIsProjectsPortraitGridDocumentMode() && !mskIsProjectsTabletLandscapeViewport()) {
				isMobileProjects = true;
			}
			const portraitGridLines =
				isPortraitMindmap || portraitSketchLikeGrid || mskIsProjectsPortraitSketchGridViewport();
			let portraitLineScale = 1;
			try {
				if (portraitGridLines) portraitLineScale = mskProjectsPortraitReferenceScale();
			} catch (_) {}
			let phoneLineAdj = 1;
			try {
				if (
					phonePortraitProjectsChain &&
					!tabletPortraitProjectsChain &&
					typeof mskGetPhonePortraitProfileFactors === 'function'
				) {
					phoneLineAdj = mskGetPhonePortraitProfileFactors().lineAdj || 1;
				}
			} catch (_) {}
			if (isMobileProjects) {
				const scale = 1;
				const phonePortraitLineMul =
					phonePortraitProjectsChain && !tabletPortraitProjectsChain ? phoneLineAdj : 1;
				const phoneLinesOnly =
					!!(phonePortraitProjectsChain && !tabletPortraitProjectsChain);
				const svgScale = (n) =>
					n * scale * (portraitGridLines ? portraitLineScale : 1) * phonePortraitLineMul;
				/*
				 * Telefon: streger skal stoppe udenfor ringene (ikke ind over tekst),
				 * og for korte kæde-streger skal forlænges — uden at røre tablet-lock.
				 */
				const phoneLineClear = (n) => (phoneLinesOnly ? svgScale(n) : 0);
				/*
				 * p435: Bevar negative gaps (streger når ind mod ring/hjerne).
				 * Math.max(..., +12/+14px) åd korte spænd på rigtig Safari
				 * (mindre højde end Chrome DevTools) → stubbe ift. design-preview.
				 */
				const phoneGapOut = (gap, minPx) => {
					if (!phoneLinesOnly) return gap;
					if (gap < 0) return gap;
					const clear = phoneLineClear(Math.max(4, Math.round(minPx * 0.4)));
					return Math.max(gap, clear);
				};
				/* Samme vandrette tykkelse på alle phone-portræt-streger (tykkere end p721). */
				const MSK_PHONE_SPOKE_STROKE_CSS = 210;
				/*
				 * Under PT ref-canvas: design-px × fit → client, så visuel tykkelse
				 * matcher DevTools (210 design-px skaleret) — ikke faste 210 skærm-px (p755).
				 */
				const phonePtClientDelta = (designPx) => {
					try {
						if (document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')) {
							const fit = mskProjectsPhonePortraitFitNow();
							return Math.max(1, designPx * (fit > 0.05 ? fit : 1));
						}
					} catch (_) {}
					return designPx;
				};
				const phoneSpokeStrokeH = () => {
					try {
						const dy = phonePtClientDelta(MSK_PHONE_SPOKE_STROKE_CSS);
						const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
						const t1 = mskSvgPointFromClientPx(currentSvg, 0, dy);
						return Math.max(1, Math.abs(t1.y - t0.y) || dy);
					} catch (_) {
						return MSK_PHONE_SPOKE_STROKE_CSS;
					}
				};
				/* De 4 streger over hjernen: fælles lift (telefon-portræt). */
				const phoneUpperChainLiftY = () => {
					if (!phoneLinesOnly) return 0;
					try {
						const dy = phonePtClientDelta(16);
						const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
						const p1 = mskSvgPointFromClientPx(currentSvg, 0, dy);
						return Math.abs(p1.y - p0.y) || svgScale(14);
					} catch (_) {
						return svgScale(14);
					}
				};
				/* Kun de 2 øverste (Rep↔Dur, Nat↔Ung): ekstra lift (p729 stadig lidt højt). */
				const phoneTopTwoSpokesExtraLiftY = () => {
					if (!phoneLinesOnly) return 0;
					try {
						const dy = phonePtClientDelta(3);
						const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
						const p1 = mskSvgPointFromClientPx(currentSvg, 0, dy);
						return Math.abs(p1.y - p0.y) || svgScale(3);
					} catch (_) {
						return svgScale(3);
					}
				};
				/* Kun portræt-grid: træk hjernestregerne til Twister/Kø-Bajer lidt op (matcher højere noder) */
				const portraitUnderBrainStrokePullUp =
					portraitGridLines ? svgScale(16) : 0;
				/* Kun portræt: venstre streg (Twister) lidt højere end højre (Kø-Bajer) */
				const portraitUnderBrainLeftStrokeExtraPullUp =
					portraitGridLines ? svgScale(12) : 0;
				/* Øvre kæde (Rep↔Dur, Dur↔hjerne, Nat↔Ung, Ung↔hjerne): ekstra forkortelse */
				const portraitUpperLineMul =
					phonePortraitProjectsChain && !tabletPortraitProjectsChain
						? 0.88 * phoneLineAdj
						: 0.88;
				/* Telefon = samme stregtykkelse som tablet (skaleret) — ikke oppustede “klatter” */
				const phoneBrainStrokeMul = 1;
				try {
					currentSvg.querySelectorAll('.mindmap-line:not(.dynamic-mindmap-line)').forEach((el) => {
						el.dataset.mobileHidden = '1';
						el.style.setProperty('display', 'none', 'important');
						el.style.setProperty('opacity', '0', 'important');
						el.style.setProperty('visibility', 'hidden', 'important');
					});
				} catch {}

				const findNode = (hrefPart) =>
					Array.from(currentNodes).find((n) =>
						((n.getAttribute('href') || '').toLowerCase()).includes(hrefPart)
					);

				const repop = findNode('repop');
				const naturli = findNode('naturli');
				const durex = findNode('durex');
				const unge = findNode('unge-mod-uv');
				const twister = findNode('twister');
				const kobajer = findNode('kobajer');
				const brainfarts = findNode('brainfarts');
				const byens = findNode('byens-landhandel');

				const pt = (rect, kind) => {
					if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
					const cx = rect.left + rect.width / 2;
					const cy = rect.top + rect.height / 2;
					let px = cx;
					let py = cy;
					if (kind === 'top') py = rect.top;
					else if (kind === 'bottom') py = rect.top + rect.height;
					else if (kind === 'left') px = rect.left;
					else if (kind === 'right') px = rect.left + rect.width;
					return mskSvgPointFromClientPx(currentSvg, px, py);
				};

				const lineImg = (assetPath, a, b, heightPx, opts) => {
					if (!a || !b) return;
					opts = opts || {};
					const gapA = opts.gapA !== undefined ? opts.gapA : svgScale(8);
					const gapB = opts.gapB !== undefined ? opts.gapB : svgScale(8);
					const lenMul = opts.lenMul != null ? opts.lenMul : 1;
					const angleOffsetDeg = opts.angleOffsetDeg != null ? opts.angleOffsetDeg : 0;
					const mirror = !!opts.mirror;
					const ax = a.x, ay = a.y;
					const bx = b.x, by = b.y;
					const dx = bx - ax;
					const dy = by - ay;
					const dist = Math.sqrt(dx * dx + dy * dy) || 1;
					const ux = dx / dist;
					const uy = dy / dist;
					const sx = ax + ux * gapA;
					const sy = ay + uy * gapA;
					const ex = bx - ux * gapB;
					const ey = by - uy * gapB;
					const baseLen = Math.max(0, Math.sqrt((ex - sx) ** 2 + (ey - sy) ** 2));
					let len = baseLen * lenMul * mindmapLineLenMul;
					/*
					 * Telefon-portræt: aldrig tegn forbi gap-endpoint (lenMul>1 + mindmapLineLenMul
					 * må ikke stikke ind i ovalerne — Brainfarts m.m.).
					 */
					if (phoneLinesOnly) len = Math.min(len, baseLen);
					if (len < 6) return;
					/*
					 * Telefon-portræt: alle streger samme tykkelse som Kø→Byens (ingen thin-cap).
					 * Tablet/desktop beholder heightPx uændret.
					 */
					let strokeH = phoneLinesOnly ? phoneSpokeStrokeH() : heightPx;
					let angle = Math.atan2(ey - sy, ex - sx) * 180 / Math.PI + angleOffsetDeg;
					const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
					img.setAttribute('href', assetPath);
					img.setAttributeNS('http://www.w3.org/1999/xlink', 'href', assetPath);
					img.setAttribute('x', String(sx));
					img.setAttribute('y', String(sy - (strokeH / 2)));
					img.setAttribute('width', String(len));
					img.setAttribute('height', String(strokeH));
					img.setAttribute('opacity', '1');
					img.setAttribute('preserveAspectRatio', 'none');
					/* mirror: vandret spejl af streg-asset omkring midtpunkt (hver streg for sig) */
					if (mirror) {
						const mx = (sx + ex) * 0.5;
						const my = (sy + ey) * 0.5;
						img.setAttribute(
							'transform',
							`translate(${mx} ${my}) scale(-1 1) translate(${-mx} ${-my}) rotate(${angle} ${sx} ${sy})`
						);
					} else {
						img.setAttribute('transform', `rotate(${angle} ${sx} ${sy})`);
					}
					img.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
					if (opts.spokeId) img.setAttribute('data-msk-spoke', String(opts.spokeId));
					img.style.pointerEvents = 'none';
					img.style.display = 'block';
					img.style.visibility = 'visible';
					img.style.imageRendering = 'crisp-edges';
					img.style.filter = 'none';
					currentSvg.appendChild(img);
				};

				/* LS→PT: ring-webp’er overlapper ofte — brug node-kanter når ring-gap er for lille. */
				const phoneChainEnds = (ringA, ringB, nodeA, nodeB, kindA, kindB, minGap) => {
					const need = minGap != null ? minGap : svgScale(72);
					const tryPair = (ra, rb) => {
						if (!ra || !rb || ra.width < 4 || rb.width < 4) return null;
						const a = pt(ra, kindA);
						const b = pt(rb, kindB);
						const d = Math.hypot(b.x - a.x, b.y - a.y);
						if (d < need) return null;
						return { a, b, dist: d };
					};
					return tryPair(ringA, ringB) || tryPair(nodeA, nodeB) || null;
				};
				/*
				 * p764: ring-overlay (ellers node) + clearance UDENFOR oval — aldrig nodeTop+N / negativ gapB
				 * der stikker ind i fill (p763-pierce under hjernen).
				 */
				const phoneRingRectFor = (hrefPart, fallbackRect) => {
					if (!phoneLinesOnly) return fallbackRect;
					try {
						const rings = container.querySelectorAll('.msk-portrait-ring-overlay');
						for (let ri = 0; ri < rings.length; ri++) {
							const href = (rings[ri].dataset.nodeHref || '').toLowerCase();
							if (!href.includes(hrefPart)) continue;
							const rr = rings[ri].getBoundingClientRect();
							if (rr.width >= 8 && rr.height >= 8) return rr;
						}
					} catch (_) {}
					return fallbackRect;
				};
				const phoneOuterClearY = (designPx) => {
					const want = designPx != null ? designPx : 12;
					let clear = svgScale(want);
					try {
						const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
						const p1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(want));
						clear = Math.abs(p1.y - p0.y) || clear;
					} catch (_) {}
					return clear;
				};

				const bRect = currentBrain.getBoundingClientRect();
				/*
				 * .brain bbox inkluderer kornkrans (~200px) mens ansigtet er --projectsBrainSize (~141).
				 * Under-hjerne-streger skal starte ved ansigt-kanten — ellers stubs efter LS→PT.
				 */
				let brainFaceRect = bRect;
				try {
					let facePx = 0;
					const cssBrain = getComputedStyle(document.documentElement)
						.getPropertyValue('--projectsBrainSize')
						.trim();
					facePx = parseFloat(cssBrain) || 0;
					/* --projectsBrainSize er design-px; under PT ref-canvas skal ansigt måles i skærm-px (×fit). */
					try {
						if (
							facePx > 40 &&
							document.documentElement.classList.contains('msk-projects-phone-pt-ref-canvas')
						) {
							facePx = facePx * (mskProjectsPhonePortraitFitNow() || 1);
						}
					} catch (_) {}
					if (!(facePx > 40)) {
						const faceEl =
							currentBrain.querySelector('img, svg, .brain__face, .brain-face') || null;
						if (faceEl) {
							const fr = faceEl.getBoundingClientRect();
							facePx = Math.min(fr.width, fr.height) || 0;
						}
					}
					if (facePx > 40 && facePx < Math.min(bRect.width, bRect.height) * 0.92) {
						const cx = bRect.left + bRect.width / 2;
						const cy = bRect.top + bRect.height / 2;
						const half = facePx / 2;
						brainFaceRect = {
							left: cx - half,
							top: cy - half,
							right: cx + half,
							bottom: cy + half,
							width: facePx,
							height: facePx,
						};
					}
				} catch (_) {
					brainFaceRect = bRect;
				}
				const brainTop = pt(brainFaceRect, 'top');
				const brainBottom = pt(brainFaceRect, 'bottom');
				const brainLeft = pt(brainFaceRect, 'left');
				const brainRight = pt(brainFaceRect, 'right');

				const repRect = repop && repop.getBoundingClientRect();
				const natRect = naturli && naturli.getBoundingClientRect();
				const durRect = durex && durex.getBoundingClientRect();
				const ungRect = unge && unge.getBoundingClientRect();
				const twiRect = twister && twister.getBoundingClientRect();
				const kobRect = kobajer && kobajer.getBoundingClientRect();
				const brfRect = brainfarts && brainfarts.getBoundingClientRect();
				const byeRect = byens && byens.getBoundingClientRect();

				/* Kun portræt: Repop↔Durex-stregen lidt ned */
				const repDurexPortraitLineDy = portraitGridLines ? svgScale(10) : 0;
				/* Kun portræt: Tw↔Brainfarts og Kø↔Byens — mindre “shift up” så stregen sætter lidt lavere */
				const portraitBottomRowLineTune = portraitGridLines;

				if (repRect && durRect) {
					const repBot = pt(repRect, 'bottom');
					const durTop = pt(durRect, 'top');
					let repDurexLineH = svgScale(210);
					let repDurexIpadPortraitExtraDy = 0;
					let repDurexGapA = svgScale(2);
					let repDurexGapB = svgScale(2);
					let repDurexLenMul = 1.04 * portraitUpperLineMul;
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('repDurex');
							if (ic) {
								repDurexLineH = svgScale(ic.lineH);
								repDurexIpadPortraitExtraDy = svgScale(ic.extraDy);
								repDurexGapA = svgScale(ic.gapA);
								repDurexGapB = svgScale(ic.gapB);
								repDurexLenMul = ic.lenMul;
							} else {
								repDurexLineH = svgScale(252);
								repDurexIpadPortraitExtraDy = svgScale(7);
								repDurexGapA = svgScale(34);
							}
						}
					} catch (_) {}
					let repDurexA = {
						x: repBot.x,
						y: repBot.y + repDurexPortraitLineDy + repDurexIpadPortraitExtraDy,
					};
					let repDurexB = {
						x: durTop.x,
						y: durTop.y + repDurexPortraitLineDy + repDurexIpadPortraitExtraDy,
					};
					if (phoneLinesOnly) {
						/*
						 * p783: Rep↔Dur — tipPad+clear på NODE (ikke kæmpe ring-bbox).
						 * p788–p790: Y → +21. p791: længere (tipPad 7, clear −10).
						 * p792: Y yderligere +7 → total +28 (længde uændret).
						 */
						const tipPad = phoneOuterClearY(7);
						const clearRep = -phoneOuterClearY(10);
						const clearDur = -phoneOuterClearY(10);
						const nudgeDown = phoneOuterClearY(28);
						const ra = pt(repRect, 'bottom');
						const rb = pt(durRect, 'top');
						repDurexA = { x: ra.x, y: ra.y - tipPad + nudgeDown };
						repDurexB = { x: rb.x, y: rb.y + tipPad + nudgeDown };
						if (!(repDurexB.y > repDurexA.y + phoneOuterClearY(20))) {
							repDurexA.y = ra.y + nudgeDown;
							repDurexB.y = rb.y + nudgeDown;
						}
						/* tipPad+clear: negativ clear = tip ind mod chalk; nudgeDown holder stregen nede. */
						repDurexGapA = tipPad + clearRep;
						repDurexGapB = tipPad + clearDur;
						repDurexLenMul = 1;
						try {
							const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(120));
							repDurexLineH = Math.max(svgScale(120), Math.abs(t1.y - t0.y) || svgScale(120));
						} catch (_) {
							repDurexLineH = svgScale(120);
						}
					}
					lineImg(
						'assets/Linje 2.webp',
						repDurexA,
						repDurexB,
						repDurexLineH,
						{
							gapA: repDurexGapA,
							gapB: repDurexGapB,
							lenMul: repDurexLenMul,
						}
					);
				}
				if (durRect) {
					const bh = (brainBottom.y - brainTop.y) || 1;
					let a = mskSvgPointFromClientPx(
						currentSvg,
						durRect.right - durRect.width * 0.30,
						durRect.top + durRect.height * 0.72
					);
					let b = { x: brainLeft.x + svgScale(52), y: brainTop.y + bh * 0.30 };
					let durexGapA = svgScale(8);
					let durexGapB = svgScale(13);
					let durexLenMul = portraitUpperLineMul;
					let durexLineH = svgScale(220);
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('durexBrain');
							if (ic) {
								const durexBrainIpadDy = svgScale(ic.brainIpadDy);
								a.y += durexBrainIpadDy;
								b.y += durexBrainIpadDy + svgScale(ic.brainExtraDy);
								durexGapB = svgScale(ic.gapB);
								durexLenMul = ic.lenMul;
								durexLineH = svgScale(ic.lineH);
							} else {
								const durexBrainIpadDy = svgScale(24);
								a.y += durexBrainIpadDy;
								b.y += durexBrainIpadDy + svgScale(26);
								durexGapB = -svgScale(10);
								durexLenMul = portraitUpperLineMul * 1.16;
								durexLineH = svgScale(318);
							}
						}
					} catch (_) {}
					durexLineH *= phoneBrainStrokeMul;
					if (phoneLinesOnly) {
						/*
						 * Øverste ende mere til venstre + tykkere streg (p410).
						 * Tidligere tykkelse var for lav til at se forskel.
						 */
						let outX = svgScale(48);
						try {
							const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const p1 = mskSvgPointFromClientPx(currentSvg, 40, 0);
							outX = Math.abs(p1.x - p0.x) || outX;
						} catch (_) {}
						a.x -= outX;
						durexGapA = phoneGapOut(durexGapA, 14);
						durexGapB = phoneGapOut(durexGapB, 16);
						/* p435: længere ind mod hjerne (matcher DevTools på Safari) */
						durexLenMul = Math.max(durexLenMul, 1.32);
						const liftY = phoneUpperChainLiftY();
						a.y -= liftY;
						b.y -= liftY;
						try {
							const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(160));
							durexLineH = Math.max(durexLineH * 1.55, Math.abs(t1.y - t0.y) || svgScale(400));
						} catch (_) {
							durexLineH = Math.max(durexLineH * 1.55, svgScale(400));
						}
					}
					lineImg('assets/linje 6.webp', a, b, durexLineH, {
						gapA: durexGapA,
						gapB: durexGapB,
						lenMul: durexLenMul,
					});
				}
				if (twiRect) {
					const shiftX = svgScale(36);
					const twBrainLineDy = svgScale(18);
					const twPortraitPullUp =
						portraitUnderBrainStrokePullUp + portraitUnderBrainLeftStrokeExtraPullUp;
					const a = {
						x: brainLeft.x - svgScale(6) + shiftX,
						y: brainBottom.y - svgScale(58) + twBrainLineDy - twPortraitPullUp,
					};
					/* Slut tættere på TWISTER-boblen (længere ud mod twister) */
					let b = {
						x: pt(twiRect, 'left').x - svgScale(28) + shiftX,
						y: pt(twiRect, 'top').y - svgScale(14) + twBrainLineDy - twPortraitPullUp,
					};
					/* Ren rotation set ovenfra (ikke flytte ankre); negativ grader = mod venstre i SVG */
					let twBrainAngleOffset = -34;
					let twBrainGapA = -svgScale(14);
					let twBrainGapB = -svgScale(10);
					let twBrainLenMul = underBrainLineLenMul * 0.98;
					let twBrainLineH = svgScale(175);
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('twBrain');
							if (ic) {
								const twTop = pt(twiRect, 'top');
								const twMid = pt(twiRect, 'center');
								b = {
									x: twMid.x + svgScale(14) + shiftX,
									y: twTop.y + svgScale(10) + svgScale(38) + twBrainLineDy - twPortraitPullUp,
								};
								twBrainAngleOffset = ic.angleOffset;
								twBrainGapB = svgScale(ic.gapB);
								twBrainLenMul = underBrainLineLenMul * ic.lenMul;
								twBrainLineH = svgScale(ic.lineH);
							} else {
								const twTop = pt(twiRect, 'top');
								const twMid = pt(twiRect, 'center');
								b = {
									x: twMid.x + svgScale(14) + shiftX,
									y: twTop.y + svgScale(10) + svgScale(38) + twBrainLineDy - twPortraitPullUp,
								};
								twBrainAngleOffset = -10;
								twBrainGapB = -svgScale(30);
								twBrainLenMul = underBrainLineLenMul * 1.22;
								twBrainLineH = svgScale(278);
							}
						}
					} catch (_) {}
					twBrainLineH *= phoneBrainStrokeMul;
					let twBrainMirror = false;
					let twBrainAsset = 'assets/linje 8.webp';
					if (phoneLinesOnly) {
						/*
						 * p772: Twister-bbox top ligger for højt (D&AD-badge) → streg endte under/i hjernen
						 * og sås ikke. Sigte ~28% ned i noden (oval-top), start pink underside, minSpan,
						 * gapB kun clear (ingen tipPad der skipper).
						 */
						const twNodeMid = pt(twiRect, 'center');
						const clear = phoneOuterClearY(8);
						let minSpan = phoneOuterClearY(80);
						const bh = Math.max(1, brainBottom.y - brainTop.y);
						let inX = svgScale(12);
						try {
							const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const p1 = mskSvgPointFromClientPx(currentSvg, 12, 0);
							const m1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(80));
							inX = Math.abs(p1.x - p0.x) || inX;
							minSpan = Math.abs(m1.y - p0.y) || minSpan;
						} catch (_) {}
						/* Oval-top under badge — ikke raw getBoundingClientRect().top */
						const twAim = mskSvgPointFromClientPx(
							currentSvg,
							twiRect.left + twiRect.width * 0.5,
							twiRect.top + twiRect.height * 0.28
						);
						a.x = brainLeft.x + inX;
						a.y = Math.min(brainTop.y + bh * 0.52, brainBottom.y - clear);
						b.x = twAim.x;
						b.y = twAim.y;
						/* Hold end under hjernen så stregen er synlig i hullet */
						if (!(b.y > brainBottom.y + clear)) {
							b.y = brainBottom.y + Math.max(minSpan * 0.55, clear * 4);
						}
						if (!(b.y > a.y + minSpan)) {
							a.y = b.y - minSpan;
						}
						const span = b.y - a.y;
						if (span > 12) {
							const pad = span * 0.05;
							a.y += pad;
							b.y -= pad;
						}
						/* p794–p795: Y +20. p797: 12/tip; p798: tipPad12+clear6=18/tip. */
						const nudgeDown = phoneOuterClearY(20);
						a.y += nudgeDown;
						b.y += nudgeDown;
						/*
						 * p807: drej mere mod venstre — hjerne-ende lidt, Twister-ende mere
						 * til venstre (større hældning); tipPad/clear uændret.
						 */
						a.x -= inX * 0.4;
						b.x -= inX;
						const tipPad = phoneOuterClearY(12);
						const tipClear = phoneOuterClearY(6);
						twBrainAngleOffset = 0;
						twBrainGapA = tipPad + tipClear;
						twBrainGapB = tipPad + tipClear;
						twBrainLenMul = 1;
						twBrainMirror = false;
						twBrainAsset = 'assets/linje 8.webp';
						try {
							const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(120));
							twBrainLineH = Math.max(120, Math.abs(t1.y - t0.y) || 120);
						} catch (_) {
							twBrainLineH = 120;
						}
					}
					lineImg(twBrainAsset, a, b, twBrainLineH, {
						gapA: twBrainGapA,
						gapB: twBrainGapB,
						lenMul: twBrainLenMul,
						angleOffsetDeg: twBrainAngleOffset,
						mirror: twBrainMirror,
						allowThickStroke: phoneLinesOnly,
						spokeId: phoneLinesOnly ? 'brain-twister' : '',
					});
				}
				if (twiRect && brfRect) {
					const twBrfDown = svgScale(8);
					let twBrfShiftUp = svgScale(portraitBottomRowLineTune ? 28 : 22);
					let twBrfGapA = -svgScale(16);
					let twBrfGapB = svgScale(0);
					let twBrfLenMul = 1.58;
					const twBot = pt(twiRect, 'bottom');
					const bfTop = pt(brfRect, 'top');
					let twBrfLineH = svgScale(232);
					let a = { x: twBot.x, y: twBot.y + twBrfDown - twBrfShiftUp };
					let b = { x: bfTop.x, y: bfTop.y + twBrfDown - twBrfShiftUp };
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('twBrainfarts');
							if (ic) {
								twBrfShiftUp = svgScale(ic.shiftUp);
								a.y = twBot.y + twBrfDown - twBrfShiftUp - svgScale(ic.liftExtra);
								b.y =
									bfTop.y + twBrfDown - twBrfShiftUp - svgScale(ic.liftExtra) + svgScale(ic.bfDownExtra);
								twBrfLineH = svgScale(ic.lineH);
								twBrfGapA = svgScale(ic.gapA);
								twBrfGapB = svgScale(ic.gapB);
								twBrfLenMul = ic.lenMul;
							} else {
								twBrfShiftUp = svgScale(48);
								a.y = twBot.y + twBrfDown - twBrfShiftUp - svgScale(12);
								b.y = bfTop.y + twBrfDown - twBrfShiftUp - svgScale(12) + svgScale(10);
								twBrfLineH = svgScale(322);
								twBrfGapA = svgScale(8);
								twBrfGapB = svgScale(2);
								twBrfLenMul = 1.34;
							}
						}
					} catch (_) {}
					/*
					 * Telefon PT: Twister→Brainfarts — ankre på RING-overlay (ikke node-bbox).
					 * D&AD/trekant gør node-gap for kort på Safari (p805–p806). p872: ring + blød clear.
					 */
					try {
						if (phoneLinesOnly) {
							const clear = -phoneOuterClearY(10);
							const tipPad = phoneOuterClearY(6);
							const twR = phoneRingRectFor('twister', twiRect);
							const bfR = phoneRingRectFor('brainfarts', brfRect);
							const ta = pt(twR, 'bottom');
							const tb = pt(bfR, 'top');
							a = { x: ta.x, y: ta.y - tipPad };
							b = { x: ta.x, y: tb.y + tipPad };
							if (!(b.y > a.y + phoneOuterClearY(20))) {
								a.y = ta.y;
								b.y = tb.y;
							}
							twBrfGapA = tipPad + clear;
							twBrfGapB = tipPad + clear;
							twBrfLenMul = 1;
							try {
								const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
								const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(96));
								twBrfLineH = Math.max(svgScale(120), Math.abs(t1.y - t0.y) || svgScale(120));
							} catch (_) {
								twBrfLineH = svgScale(120);
							}
						}
					} catch (_) {}
					lineImg(
						'assets/linje 3.webp',
						a,
						b,
						twBrfLineH,
						{
							gapA: twBrfGapA,
							gapB: twBrfGapB,
							lenMul: twBrfLenMul,
							spokeId: phoneLinesOnly ? 'twister-brainfarts' : '',
						}
					);
				}

				if (natRect && ungRect) {
					/* Smallere (lavere height) men lidt længere (højere lenMul + lidt mindre gap) */
					const natBottomPt = pt(natRect, 'bottom');
					const ungTopPt = pt(ungRect, 'top');
					let natUngA = natBottomPt;
					let natUngB = ungTopPt;
					let natUngGapA = svgScale(6);
					let natUngGapB = svgScale(10);
					let natUngLenMul = portraitUpperLineMul * 1.1;
					let natUngLineH = svgScale(158);
					/* iPad 641–1024 portræt + lodret mindmap: længere lodret streg Nat' → UNGE */
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('natUng');
							if (ic) {
								natUngA = {
									x: natBottomPt.x,
									y: natBottomPt.y - svgScale(ic.aLift) - svgScale(ic.liftY),
								};
								natUngB = {
									x: ungTopPt.x,
									y: ungTopPt.y + svgScale(ic.bDrop) - svgScale(ic.liftY),
								};
								natUngGapA = svgScale(ic.gapA);
								natUngGapB = svgScale(ic.gapB);
								natUngLenMul = ic.lenMul;
								natUngLineH = svgScale(ic.lineH);
							} else {
								const natUngIpadLiftY = svgScale(14);
								natUngA = {
									x: natBottomPt.x,
									y: natBottomPt.y - svgScale(26) - natUngIpadLiftY,
								};
								natUngB = {
									x: ungTopPt.x,
									y: ungTopPt.y + svgScale(26) - natUngIpadLiftY,
								};
								natUngGapA = svgScale(2);
								natUngGapB = svgScale(4);
								natUngLenMul = portraitUpperLineMul * 1.32;
								natUngLineH = svgScale(198);
							}
						}
					} catch (_) {}
					if (phoneLinesOnly) {
						/*
						 * p787: Nat↔Ung — tipPad 7→4; clearNat/Ung −24/−26 (stort hop:
						 * charcoal-fade + gap til chalk; tip til/lige ved chalk-streg).
						 * p793: Y +10 (modest ned, samme ånd som Rep↔Dur; længde uændret).
						 */
						const tipPad = phoneOuterClearY(4);
						const clearNat = -phoneOuterClearY(24);
						const clearUng = -phoneOuterClearY(26);
						const nudgeDown = phoneOuterClearY(10);
						const na = pt(natRect, 'bottom');
						const nb = pt(ungRect, 'top');
						natUngA = { x: na.x, y: na.y - tipPad + nudgeDown };
						natUngB = { x: nb.x, y: nb.y + tipPad + nudgeDown };
						if (!(natUngB.y > natUngA.y + phoneOuterClearY(20))) {
							natUngA.y = na.y + nudgeDown;
							natUngB.y = nb.y + nudgeDown;
						}
						/* tipPad+clear: negativ clear = tip ind mod chalk; nudgeDown trækker stregen lidt ned. */
						natUngGapA = tipPad + clearNat;
						natUngGapB = tipPad + clearUng;
						natUngLenMul = 1;
						try {
							const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(120));
							natUngLineH = Math.max(svgScale(120), Math.abs(t1.y - t0.y) || svgScale(120));
						} catch (_) {
							natUngLineH = svgScale(120);
						}
					}
					lineImg('assets/linje 7.webp', natUngA, natUngB, natUngLineH, {
						gapA: natUngGapA,
						gapB: natUngGapB,
						lenMul: natUngLenMul,
					});
				}
				if (ungRect) {
					const ungeLineDy = svgScale(16);
					const bh = (brainBottom.y - brainTop.y) || 1;
					let a = mskSvgPointFromClientPx(
						currentSvg,
						ungRect.left + ungRect.width * 0.34,
						ungRect.top + ungRect.height * 0.62
					);
					a.y += ungeLineDy;
					let b = { x: brainRight.x - svgScale(52), y: brainTop.y + bh * 0.30 + ungeLineDy };
					let ungeGapA = svgScale(4);
					let ungeGapB = svgScale(5);
					let ungeLenMul = portraitUpperLineMul * 1.08;
					let ungeLineH = svgScale(220);
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('ungeBrain');
							if (ic) {
								b.y += svgScale(ic.bExtraDy);
								ungeGapB = svgScale(ic.gapB);
								ungeLenMul = ic.lenMul;
								ungeLineH = svgScale(ic.lineH);
							} else {
								b.y += svgScale(16);
								ungeGapB = -svgScale(6);
								ungeLenMul = portraitUpperLineMul * 1.12;
								ungeLineH = svgScale(268);
							}
						}
					} catch (_) {}
					ungeLineH *= phoneBrainStrokeMul;
					if (phoneLinesOnly) {
						/*
						 * Øverste ende tydeligt mere til højre (p408).
						 * svgScale(22) blev ~8px og usynligt — brug CSS→SVG px.
						 */
						let outX = svgScale(48);
						try {
							const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const p1 = mskSvgPointFromClientPx(currentSvg, 40, 0);
							outX = Math.abs(p1.x - p0.x) || outX;
						} catch (_) {}
						a.x += outX;
						ungeGapA = phoneGapOut(ungeGapA, 14);
						ungeGapB = phoneGapOut(ungeGapB, 16);
						/* p435: længere ind mod hjerne (matcher DevTools på Safari) */
						ungeLenMul = Math.max(ungeLenMul, 1.32);
						const liftY = phoneUpperChainLiftY();
						a.y -= liftY;
						b.y -= liftY;
					}
					lineImg('assets/linje 5.webp', a, b, ungeLineH, {
						gapA: ungeGapA,
						gapB: ungeGapB,
						lenMul: ungeLenMul,
					});
				}
				if (kobRect) {
					const a = {
						x: brainRight.x - svgScale(52),
						y: brainBottom.y - svgScale(58) - portraitUnderBrainStrokePullUp,
					};
					const kobTop = pt(kobRect, 'top');
					const b = {
						x:
							mskSvgPointFromClientPx(
								currentSvg,
								kobRect.left + kobRect.width * 0.32,
								kobRect.top
							).x - svgScale(4),
						y: kobTop.y - svgScale(14) - portraitUnderBrainStrokePullUp,
					};
					let kobBrainLineH = svgScale(235) * phoneBrainStrokeMul;
					let kobBrainGapA = -svgScale(14);
					let kobBrainGapB = svgScale(2);
					let kobBrainLenMul = underBrainLineLenMul * 1.38;
					let kobBrainMirror = false;
					let kobBrainAsset = 'assets/Linje 4.webp';
					if (phoneLinesOnly) {
						/*
						 * p771: samme mid-regler som Twister (ingen tipPad der kan trigge len<6).
						 */
						const kobNodeTop = pt(kobRect, 'top');
						const kobNodeMid = pt(kobRect, 'center');
						const clear = phoneOuterClearY(8);
						const minSpan = phoneOuterClearY(80);
						const bh = Math.max(1, brainBottom.y - brainTop.y);
						let inX = svgScale(12);
						try {
							const p0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const p1 = mskSvgPointFromClientPx(currentSvg, 12, 0);
							inX = Math.abs(p1.x - p0.x) || inX;
						} catch (_) {}
						a.x = brainRight.x - inX;
						a.y = brainTop.y + bh * 0.5;
						b.x = kobNodeMid.x - inX * 0.2;
						b.y = kobNodeTop.y;
						if (!(b.y > a.y + minSpan)) {
							a.y = b.y - minSpan;
						}
						const span = b.y - a.y;
						if (span > 12) {
							const pad = span * 0.05;
							a.y += pad;
							b.y -= pad;
						}
						/* p795: Y +20. p798: samme tipPad12+clear6=18/tip som brain→Twister. */
						const nudgeDown = phoneOuterClearY(20);
						a.y += nudgeDown;
						b.y += nudgeDown;
						/* p812: brain→Købajer begge ender lidt op (−8 design-px); Twister urørt */
						const nudgeUp = phoneOuterClearY(8);
						a.y -= nudgeUp;
						b.y -= nudgeUp;
						const tipPad = phoneOuterClearY(12);
						const tipClear = phoneOuterClearY(6);
						kobBrainGapA = tipPad + tipClear;
						kobBrainGapB = tipPad + tipClear;
						kobBrainLenMul = 1;
						kobBrainMirror = false;
						kobBrainAsset = 'assets/linje 8.webp';
						try {
							const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(120));
							kobBrainLineH = Math.max(120, Math.abs(t1.y - t0.y) || 120);
						} catch (_) {
							kobBrainLineH = 120;
						}
					}
					lineImg(kobBrainAsset, a, b, kobBrainLineH, {
						gapA: kobBrainGapA,
						gapB: kobBrainGapB,
						lenMul: kobBrainLenMul,
						mirror: kobBrainMirror,
						spokeId: phoneLinesOnly ? 'brain-kobajer' : '',
					});
				}
				if (kobRect && byeRect) {
					const kobByeDown = svgScale(22);
					/* Samme længde/vinkel — parallelforskydning op + mod venstre; portræt: lidt mindre op-træk */
					let kobByeShiftUpPx = portraitBottomRowLineTune ? 44 : 54;
					try {
						const icShift = mskIpadPortraitLineLock('kobBye');
						if (icShift && icShift.shiftUp != null) kobByeShiftUpPx = icShift.shiftUp;
					} catch (_) {}
					const kobByeShiftUp = svgScale(kobByeShiftUpPx);
					const kobByeShiftLeft = svgScale(18);
					const a0 = pt(kobRect, 'bottom');
					const b0 = pt(byeRect, 'top');
					/* iPad 641–1024 portræt + lodret mindmap: længere streg Kø → Byens (kun her) */
					let kobByeTopInsetX = svgScale(34);
					let kobByeLenMul = 1.88;
					let kobByeStartNudgeX = 0;
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('kobBye');
							if (ic) {
								kobByeTopInsetX = svgScale(ic.topInsetX);
								kobByeLenMul = ic.lenMul;
								kobByeStartNudgeX = svgScale(ic.startNudgeX);
							} else {
								kobByeTopInsetX = svgScale(84);
								kobByeLenMul = 2.24;
								kobByeStartNudgeX = -svgScale(24);
							}
						}
					} catch (_) {}
					const a = {
						x: a0.x - kobByeShiftLeft + kobByeStartNudgeX,
						y: a0.y + kobByeDown - kobByeShiftUp,
					};
					const b = {
						x: b0.x + kobByeTopInsetX - kobByeShiftLeft,
						y: b0.y + kobByeDown - kobByeShiftUp,
					};
					/* iPad portræt mindmap: loddret; forkort mest fra nedefra (Byens-ende) */
					let kobByeLineH = svgScale(220);
					let kobByeLineGapA = -svgScale(8);
					let kobByeLineGapB = -svgScale(8);
					try {
						if (portraitGridLines) {
							const ic = mskIpadPortraitLineLock('kobBye');
							if (ic) {
								a.x += svgScale(ic.alignX);
								b.x = a.x;
								a.y -= svgScale(ic.ipadLift);
								b.y -= svgScale(ic.ipadLift);
								b.y -= svgScale(ic.bfExtraUp);
								a.y += svgScale(ic.portraitDown);
								b.y += svgScale(ic.portraitDown);
								kobByeLineGapB = svgScale(ic.gapB);
								kobByeLineH = svgScale(ic.lineH);
							} else {
								a.x += svgScale(52);
								b.x = a.x;
								const kobByeIpadLift = svgScale(10);
								a.y -= kobByeIpadLift;
								b.y -= kobByeIpadLift;
								b.y -= svgScale(10);
								const kobByePortraitDown = svgScale(14);
								a.y += kobByePortraitDown;
								b.y += kobByePortraitDown;
								kobByeLineGapB = svgScale(14);
								kobByeLineH = svgScale(268);
							}
						}
					} catch (_) {}
					if (phoneLinesOnly) {
						/*
						 * p781: tipPad 14 / clear 6. p801: tipPad 8 / clear −6 — længere
						 * (webp-fade; synlig tip lige udenfor chalk, Twister→Brainfarts samme).
						 * Net tip = clear; tipPad canceles i gap = tipPad+clear.
						 */
						const clear = -phoneOuterClearY(6);
						const tipPad = phoneOuterClearY(8);
						const ka = pt(kobRect, 'bottom');
						const kb = pt(byeRect, 'top');
						a.x = ka.x;
						b.x = ka.x;
						a.y = ka.y - tipPad;
						b.y = kb.y + tipPad;
						if (!(b.y > a.y + phoneOuterClearY(20))) {
							a.y = ka.y;
							b.y = kb.y;
						}
						kobByeLineGapA = tipPad + clear;
						kobByeLineGapB = tipPad + clear;
						kobByeLenMul = 1;
						try {
							const t0 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(0));
							const t1 = mskSvgPointFromClientPx(currentSvg, 0, phonePtClientDelta(210));
							kobByeLineH = Math.max(210, Math.abs(t1.y - t0.y) || 210);
						} catch (_) {
							kobByeLineH = 210;
						}
					}
					/* lenMul ganges kun med mindmapLineLenMul i lineImg — ikke underBrainLineLenMul (0.77), ellers blev strækket næsten usynligt */
					lineImg('assets/linje 1.webp', a, b, kobByeLineH, {
						gapA: kobByeLineGapA,
						gapB: kobByeLineGapB,
						lenMul: kobByeLenMul,
						allowThickStroke: phoneLinesOnly,
						spokeId: phoneLinesOnly ? 'kobajer-byens' : '',
					});
				}

				return;
			}
		} catch {}

		/* Portræt-grid (telefon + tablet): aldrig 8 radiale desktop-streger ovenpå kæde-layoutet */
		try {
			if (
				container &&
				(container.classList.contains('projects-mindmap--portrait') ||
					mskIsProjectsPortraitGridDocumentMode() ||
					mskIsProjectsPortraitSketchGridViewport())
			) {
				return;
			}
		} catch (_) {}

		// If we previously hid static lines for mobile, restore them for desktop/tablet.
		try {
			currentSvg.querySelectorAll('.mindmap-line[data-mobile-hidden="1"]').forEach((el) => {
				el.removeAttribute('data-mobile-hidden');
				el.style.removeProperty('display');
				el.style.removeProperty('opacity');
				el.style.removeProperty('visibility');
			});
		} catch {}
		
		console.log('Brain center:', centerX, centerY);
		console.log('Container dimensions:', containerRect.width, containerRect.height);
		
		// Create hand-drawn lines to each project node
		currentNodes.forEach((node, index) => {
			if (container && container.classList.contains('projects-mindmap--portrait')) return;
			const nodeRect = node.getBoundingClientRect();
			const nodeCenterSvg = svgCenterFromRect(currentSvg, nodeRect, containerRect);
			const nodeX = nodeCenterSvg.x;
			const nodeY = nodeCenterSvg.y;
			
			console.log(`Node ${index} (${node.textContent.trim()}):`, nodeX, nodeY);
			
			// Check if node has valid dimensions
			if (nodeRect.width === 0 || nodeRect.height === 0) {
				console.log(`Node ${index} has zero dimensions! Skipping line creation.`);
				return;
			}
			
			// Special case: BRAINFARTS - render linje 8.webp asset line from brain center to node
			const nodeTextBrainfarts = node.textContent.trim();
			const nodeHrefBrainfarts = node.getAttribute('href') || '';
			if (nodeTextBrainfarts === 'BRAINFARTS' || nodeHrefBrainfarts.includes('brainfarts') || nodeHrefBrainfarts.includes('project1')) {
				try {
					const existingBf = currentSvg.querySelector('image.brainfarts-brain-line');
					if (existingBf && mskProjectsIpadLsMindmapSpokeIsLocked(existingBf)) return;
				} catch (_) {}
				console.log(`✓ BRAINFARTS detected at index ${index} - creating Linje 8.webp asset line`);
				
				const bfShortLs = mskIsProjectsShortLandscapeViewport();
				let brainStartX;
				let brainStartY;
				let lineEndX;
				let lineEndY;
				if (ipadLsLeftSpokePoints) {
					const pts = mskBrainfartsIpadLandscapeLinePoints(
						containerRect,
						brainRect,
						null,
						node,
						nodeRect
					);
					brainStartX = pts.brainStartX;
					brainStartY = pts.brainStartY;
					lineEndX = pts.lineEndX;
					lineEndY = pts.lineEndY;
				} else {
					// Start from slightly backward of the brain center (extending toward brain)
					const brainRadius = Math.min(brainRect.width, brainRect.height) / 2;
					const deltaX = nodeX - centerX;
					const deltaY = nodeY - centerY;
					const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
					// Extend backward from brain center to make line longer toward brain (desktop: længere i begge ender)
					const brainExtension = brainRadius * (desktopProjectsWide ? 0.52 : 0.38);
					brainStartX = centerX - (deltaX / distance) * brainExtension;
					brainStartY = centerY - (deltaY / distance) * brainExtension;
					
					// Calculate end point - extend closer to/past the BRAINFARTS node
					const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
					let bfExtensionMul = bfShortLs ? 2.06 : desktopProjectsWide ? 2.82 : 1.28;
					/* Phone LS: forkort kun fra cirkel-enden */
					if (mskIsProjectsPhoneLandscapeViewport()) {
						bfExtensionMul = 1.42;
					}
					const extensionAmount = nodeRadius * bfExtensionMul;
					lineEndX = nodeX + (deltaX / distance) * extensionAmount;
					lineEndY = nodeY + (deltaY / distance) * extensionAmount;
				}
				
				// Calculate rotation and length for the image asset
				const angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
				const lineLength = ipadLsLeftSpokePoints
					? Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2)
					: Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2) * spokeLenMul;
				const bfWidthMul = ipadLsLeftSpokePoints ? 1 : bfShortLs ? 1.14 : 1;
				
				console.log('BRAINFARTS Linje 8 details (from center):', { brainStartX, brainStartY, lineEndX, lineEndY, angle, lineLength });
				
				// Create image element for the line
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/linje 8.webp');
				lineImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'assets/linje 8.webp'); // xlink:href for compatibility
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - lineH(390) / 2)); // half of scaled line height
				lineImage.setAttribute(
					'width',
					ipadLsLeftSpokePoints
						? lineLength
						: lineLength * mindmapLineLenMul * bfWidthMul
				);
				lineImage.setAttribute('height', String(lineH(390)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none');
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add(
					'mindmap-line',
					'dynamic-mindmap-line',
					'mobile-mindmap-line',
					'brainfarts-brain-line'
				);
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				lineImage.style.pointerEvents = 'auto';
				lineImage.style.display = 'block';
				lineImage.style.visibility = 'visible';
				lineImage.style.imageRendering = 'crisp-edges';
				lineImage.style.filter = 'none';
				
				currentSvg.appendChild(lineImage);
				if (ipadLsLeftSpokePoints && nodeRect.width > 8) {
					mskProjectsIpadLsLockMindmapSpoke(lineImage);
				}
				console.log(`✓ BRAINFARTS linje 8.webp asset line created and added to SVG`);
				return; // Skip the hand-drawn line creation for BRAINFARTS
			}
			
			// Special case: KØ-BAJER - render linje 4.webp asset line from brain center to node
			const nodeTextKobajer = node.textContent.trim();
			const nodeHrefKobajer = node.getAttribute('href') || '';
			if (nodeTextKobajer === 'KØ-BAJER' || nodeHrefKobajer.includes('kobajer')) {
				console.log(`✓ KØ-BAJER detected at index ${index} - creating Linje 4.webp asset line`);
				
				// Start from slightly backward of the brain center (extending toward brain)
				const brainRadius = Math.min(brainRect.width, brainRect.height) / 2;
				const deltaX = nodeX - centerX;
				const deltaY = nodeY - centerY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
				// Extend backward from brain center to make line longer toward brain
				const brainExtension = brainRadius * 0.1; // Extend 10% of brain radius backward (slightly longer)
				const brainStartX = centerX - (deltaX / distance) * brainExtension;
				const brainStartY = centerY - (deltaY / distance) * brainExtension;
				
				// Calculate end point - extend to/past the KØ-BAJER node
				const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
				// Kort mobil-landscape: længere ud mod Kø-Bajer-boblen
				const kobShortLs = mskIsProjectsShortLandscapeViewport();
				let extensionMul = kobShortLs ? 2.02 : desktopProjectsWide ? 1.92 : 1.36;
				/* Phone LS: forkort kun fra cirkel-enden */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					extensionMul = 1.48;
				}
				const extensionAmount = nodeRadius * extensionMul;
				const lineEndX = nodeX + (deltaX / distance) * extensionAmount;
				const lineEndY = nodeY + (deltaY / distance) * extensionAmount;
				
				// Calculate rotation and length for the image asset
				const angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
				const lineLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2) * spokeLenMul;
				const kobWidthMul = kobShortLs ? 1.12 : 1;
				
				console.log('KØ-BAJER Linje 4 details (from center):', { brainStartX, brainStartY, lineEndX, lineEndY, angle, lineLength });
				
				// Create image element for the line - use same pattern as BRAINFARTS
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/Linje 4.webp');
				lineImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'assets/Linje 4.webp'); // xlink:href for compatibility
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - lineH(400) / 2));
				lineImage.setAttribute('width', lineLength * mindmapLineLenMul * kobWidthMul);
				lineImage.setAttribute('height', String(lineH(400)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none');
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				lineImage.style.pointerEvents = 'auto';
				lineImage.style.display = 'block';
				lineImage.style.visibility = 'visible';
				lineImage.style.imageRendering = 'crisp-edges';
				lineImage.style.filter = 'none';
				
				currentSvg.appendChild(lineImage);
				console.log('✓ KØ-BAJER Linje 4.webp asset line created and added to SVG');
				
				return; // Skip further hand-drawn processing for KØ-BAJER
			}
			
			// Special case: DUREX X GUESS WHO - render linje 6.webp asset line from brain center to node
			const nodeTextDurex = node.textContent.trim();
			const nodeHrefDurex = node.getAttribute('href') || '';
			if (nodeTextDurex === 'DUREX X GUESS WHO' || nodeHrefDurex.includes('durex')) {
				console.log(`✓ DUREX X GUESS WHO detected at index ${index} - creating linje 6.webp asset line`);
				
				// Start from the center of the brain
				const brainCenterX = centerX;
				const brainCenterY = centerY;
				
				// Calculate end point - stop before reaching the DUREX node
				const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
				const deltaX = nodeX - brainCenterX;
				const deltaY = nodeY - brainCenterY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
				// Stop før/ved node-cirklen. Desktop: tæt på centrum; ellers ældre større hul.
				let durexGapMul = desktopProjectsWide ? 0.02 : 0.32;
				if (ipadLandscapeLines) durexGapMul = 0.64;
				const gapDistance = nodeRadius * durexGapMul;
				const lineEndX = nodeX - (deltaX / distance) * gapDistance;
				const lineEndY = nodeY - (deltaY / distance) * gapDistance;
				
				// Add gap from brain center (smaller gap => longer toward brain)
				let brainGapDistance = nodeRadius * 0.08; // Smaller gap => longer toward brain
				/* Phone LS: forlæng lidt mod hjernen */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					brainGapDistance = nodeRadius * 0.02;
				}
				const brainStartX = brainCenterX + (deltaX / distance) * brainGapDistance;
				const brainStartY = brainCenterY + (deltaY / distance) * brainGapDistance;
				
				// Calculate rotation and length for the image asset
				const angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
				const calculatedLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2);
				const lineLength = calculatedLength; // Use full length
				/* Uden denne: mindmapLineLenMul (0.92) forkorter <image width> så streget stopper synligt før lineEnd — hul mod Durex-cirklen */
				let durexLineWidthMul = desktopProjectsWide ? 1 : mindmapLineLenMul;
				if (ipadLandscapeLines) durexLineWidthMul = 1;
				
				console.log('DUREX linje 6 details (from center):', { brainStartX, brainStartY, lineEndX, lineEndY, angle, lineLength });
				
				// Create image element for the line
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/linje 6.webp');
				lineImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'assets/linje 6.webp'); // xlink:href for compatibility
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - lineH(300) / 2));
				lineImage.setAttribute('width', lineLength * durexLineWidthMul);
				lineImage.setAttribute('height', String(lineH(300)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none');
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				lineImage.style.pointerEvents = 'auto';
				lineImage.style.display = 'block';
				lineImage.style.visibility = 'visible';
				lineImage.style.imageRendering = 'crisp-edges';
				lineImage.style.filter = 'none';
				
				currentSvg.appendChild(lineImage);
				console.log('✓ DUREX linje 6.webp asset line created and added to SVG');
				
				return; // Skip further hand-drawn processing for DUREX
			}
			
			// Special case: UNGE MOD UV - render linje 5.webp asset line from brain center to node (down to the right)
			const nodeTextUngeModUv = node.textContent.trim();
			const nodeHrefUngeModUv = node.getAttribute('href') || '';
			if (nodeTextUngeModUv === 'UNGE MOD UV' || nodeHrefUngeModUv.includes('unge-mod-uv')) {
				console.log(`✓ UNGE MOD UV detected at index ${index} - creating linje 5.webp asset line (down to the right)`);
				
				// Start from the center of the brain, extended backward toward brain
				const brainCenterX = centerX;
				const brainCenterY = centerY;

				/* Telefon landscape (lav/bred): linje lidt op + mod venstre — mskIsProjectsShortLandscapeViewport */
				let ungeLinePressDown = 16;
				let ungeLineShiftLeft = 0;
				let ungeShortenFromNodeEndPx = 0;
				if (mskIsProjectsShortLandscapeViewport()) {
					ungeLinePressDown = -8;
					ungeLineShiftLeft = -42;
					ungeShortenFromNodeEndPx = 22;
				} else {
					/* Desktop m.m.: forkort mod UNGE-boblen — slutpunkt trækkes mod hjernen langs stregen */
					ungeShortenFromNodeEndPx = 34;
				}
				
				// Calculate end point - extend closer to/past the UNGE MOD UV node
				const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
				const deltaX = nodeX - brainCenterX;
				const deltaY = nodeY - brainCenterY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
				// Slut tættere på cirklen i landscape (mindre “stik ind i teksten”) — lidt længere ud mod boblen
				const extensionAmount =
					mskIsProjectsShortLandscapeViewport() ? nodeRadius * 0.4 : nodeRadius * 0.55;
				let lineEndX = nodeX + (deltaX / distance) * extensionAmount;
				let lineEndY = nodeY + (deltaY / distance) * extensionAmount;
				lineEndX += ungeLineShiftLeft;
				
				// Add gap from brain center, then extend backward toward brain
				const brainRadius = Math.min(brainRect.width, brainRect.height) / 2;
				const brainGapDistance = nodeRadius * 0.4; // Gap from brain center
				const initialBrainStartX = brainCenterX + (deltaX / distance) * brainGapDistance;
				const initialBrainStartY = brainCenterY + (deltaY / distance) * brainGapDistance;
				
				// Extend backward from initial start point to make line longer toward brain
				const brainExtension = brainRadius * 0.1; // Extend 10% of brain radius backward (slightly longer)
				let brainStartX = initialBrainStartX - (deltaX / distance) * brainExtension;
				const brainStartY = initialBrainStartY - (deltaY / distance) * brainExtension;
				brainStartX += ungeLineShiftLeft;
				/* Forkort mod UNGE-enden: træk slutpunkt mod hjernen langs segmentet (ikke fra hjernen) */
				if (ungeShortenFromNodeEndPx > 0) {
					const ux = lineEndX - brainStartX;
					const uy = lineEndY - brainStartY;
					const segLen = Math.sqrt(ux * ux + uy * uy) || 1;
					const pull = Math.min(ungeShortenFromNodeEndPx, segLen * 0.42);
					lineEndX -= (ux / segLen) * pull;
					lineEndY -= (uy / segLen) * pull;
				}
				/* Hele segmentet lidt ned (samme offset i begge ender → samme vinkel) */
				const lineEndYAdj = lineEndY + ungeLinePressDown;
				const brainStartYAdj = brainStartY + ungeLinePressDown;
				
				// Calculate rotation and length for the image asset
				const angle = Math.atan2(lineEndYAdj - brainStartYAdj, lineEndX - brainStartX) * 180 / Math.PI;
				const lineLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndYAdj - brainStartYAdj) ** 2);
				
				console.log('UNGE MOD UV linje 5 details (from center, down to the right):', { brainStartX, brainStartY: brainStartYAdj, lineEndX, lineEndY: lineEndYAdj, angle, lineLength });
				
				// Create image element for the line - use same pattern as KØ-BAJER
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/linje 5.webp');
				lineImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'assets/linje 5.webp'); // xlink:href for compatibility
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartYAdj - lineH(300) / 2));
				lineImage.setAttribute('width', lineLength * mindmapLineLenMul * 1.04);
				lineImage.setAttribute('height', String(lineH(300)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none');
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartYAdj})`);
				lineImage.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				lineImage.style.pointerEvents = 'auto';
				lineImage.style.display = 'block';
				lineImage.style.visibility = 'visible';
				lineImage.style.imageRendering = 'crisp-edges';
				lineImage.style.filter = 'none';
				
				currentSvg.appendChild(lineImage);
				console.log('✓ UNGE MOD UV linje 5.webp asset line created and added to SVG (down to the right)');
				
				return; // Skip further hand-drawn processing for UNGE MOD UV
			}
			
			// Special case: Use image for BYENS LANDHANDEL (check by data-visual-key/text/href)
			const nodeTextByens = node.textContent.trim();
			const nodeHrefByens = (node.getAttribute('href') || '').toLowerCase();
			const nodeVisualKey = (node.dataset.visualKey || '').toLowerCase();
			if (nodeVisualKey === 'byens-landhandel' || nodeTextByens === 'Byens Landhandel' || nodeHrefByens.includes('byens-landhandel')) {
				try {
					const existingByens = currentSvg.querySelector('image.byens-brain-line');
					if (existingByens && mskProjectsIpadLsMindmapSpokeIsLocked(existingByens)) return;
				} catch (_) {}
				console.log('Creating line for BYENS LANDHANDEL', {nodeX, nodeY, centerX, centerY});

				let brainStartX;
				let brainStartY;
				let lineEndX;
				let lineEndY;
				let angle;
				let lineLength;

				if (ipadLsLeftSpokePoints) {
					const pts = mskByensIpadLandscapeLinePoints(
						containerRect,
						brainRect,
						null,
						node,
						nodeRect
					);
					brainStartX = pts.brainStartX;
					brainStartY = pts.brainStartY;
					lineEndX = pts.lineEndX;
					lineEndY = pts.lineEndY;
					angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
					lineLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2);
				} else {
					// Anchor the line under a specific letter instead of dead-center.
					// "Byens Landhandel": the user wants the line connected under the "e" in "Byens",
					// so we aim a bit left-of-center and slightly lower than the node center.
					let byensAnchorX = nodeRect.left - containerRect.left + nodeRect.width * 0.44;
					let byensAnchorY = nodeRect.top - containerRect.top + nodeRect.height * 0.78;

					// Start from below the top of the brain, then extend slightly toward the brain
					const initialBrainStartX = centerX;
					const initialBrainStartY = brainRect.top - containerRect.top + 50; // Below top of brain

					// End further toward the tab (extend a bit past the tab center)
					const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
					let nodeExtension = nodeRadius * (desktopProjectsWide ? 0.58 : 0.25);
					/* Phone LS: forlæng + peg mere direkte mod cirkel-centrum */
					if (mskIsProjectsPhoneLandscapeViewport()) {
						byensAnchorX = nodeRect.left - containerRect.left + nodeRect.width * 0.56;
						byensAnchorY = nodeRect.top - containerRect.top + nodeRect.height * 0.58;
						nodeExtension = nodeRadius * 0.7;
					}
					const deltaX = byensAnchorX - initialBrainStartX;
					const deltaY = byensAnchorY - initialBrainStartY;
					const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
					lineEndX = byensAnchorX + (deltaX / distance) * nodeExtension;
					lineEndY = byensAnchorY + (deltaY / distance) * nodeExtension;

					// Extend backward from the initial start point to make the line longer toward the brain
					const brainRadius = Math.min(brainRect.width, brainRect.height) / 2;
					let brainExtension = brainRadius * 0.28;
					brainStartX = initialBrainStartX - (deltaX / distance) * brainExtension;
					brainStartY = initialBrainStartY - (deltaY / distance) * brainExtension;
					/* Kort mobil-landscape: hjernens ende (peger mod hjernen) lidt ned + til venstre */
					if (mskIsProjectsShortLandscapeViewport()) {
						brainStartX -= 22;
						brainStartY += 24;
					}
					/*
					 * Phone LS (p876): tip sat ~0.09 fra toppen af pink (mål: midt). Træk
					 * tydeligt ned/ind — ~+45px Y vs p875 (+12/−16 som skubbede tippen OP).
					 * Desktop/tablet urørt. Twister-eger urørt.
					 */
					if (mskIsProjectsPhoneLandscapeViewport()) {
						brainStartX += (centerX - brainStartX) * 0.35;
						brainStartY += (centerY - brainStartY) * 0.58;
						brainStartY += 10;
					}

					angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
					lineLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2) * spokeLenMul;
				}
				
				console.log('Line details:', {brainStartX, brainStartY, lineEndX, lineEndY, angle, lineLength});
				
				// Create image element for the line
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/linje 1.webp');
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - lineH(400) / 2));
				lineImage.setAttribute('width', lineLength * (ipadLsLeftSpokePoints ? 1 : mindmapLineLenMul));
				lineImage.setAttribute('height', String(lineH(400)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none'); // Force stretching
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add(
					'mindmap-line',
					'dynamic-mindmap-line',
					'mobile-mindmap-line',
					'byens-brain-line'
				);
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				
				currentSvg.appendChild(lineImage);
				if (ipadLsLeftSpokePoints && nodeRect.width > 8) {
					mskProjectsIpadLsLockMindmapSpoke(lineImage);
				}
				console.log(`Line image created for BYENS LANDHANDEL`);
				return; // Skip the hand-drawn line creation for BYENS LANDHANDEL
			}
			
			// Special case: Use image for REPOP BY DEPOP (check by data-visual-key/text/href)
			const nodeTextRepop = node.textContent.trim();
			const nodeHrefRepop = (node.getAttribute('href') || '').toLowerCase();
			const nodeVisualKeyRepop = (node.dataset.visualKey || '').toLowerCase();
			if (nodeVisualKeyRepop === 'repop' || nodeTextRepop === 'REPOP BY DEPOP' || nodeHrefRepop.includes('repop')) {
				const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
				/* Phone LS: streg lidt ned (mere gap ved cirklen) — plads til større oval forneden */
				let tabGapDistance = nodeRadius * 0.1;
				try {
					if (mskIsProjectsPhoneLandscapeViewport()) {
						tabGapDistance = nodeRadius * 0.1 + 64;
					}
				} catch (_) {}
				const brainRadiusLine = Math.min(brainRect.width, brainRect.height) / 2;

				// Start from below the top of the brain, extended backward toward brain
				const initialBrainStartX = centerX;
				let initialBrainStartY = brainRect.top - containerRect.top + 50;
				let brainExtension = brainRadiusLine * 0.32;
				let repopLineHpx;
				let repopLineLenMul = desktopProjectsWide ? 0.99 : 0.92;

				if (ipadLandscapeLines) {
					repopLineHpx = lineH(332);
					repopLineLenMul = 1;
				} else if (mskIsProjectsShortLandscapeViewport()) {
					repopLineHpx = 200;
				} else if (desktopProjectsWide) {
					repopLineHpx = lineH(400);
				} else {
					repopLineHpx = lineH(52);
				}

				const deltaX = nodeX - initialBrainStartX;
				const deltaY = nodeY - initialBrainStartY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
				let lineEndX = nodeX - (deltaX / distance) * tabGapDistance;
				let lineEndY = nodeY - (deltaY / distance) * tabGapDistance;

				let brainStartX = initialBrainStartX - (deltaX / distance) * brainExtension;
				let brainStartY = initialBrainStartY - (deltaY / distance) * brainExtension;
				let repopLineLenScale = repopLineLenMul * mindmapLineLenMul;
				if (ipadLandscapeLines) {
					repopLineLenScale = 1;
					try {
						const ring = currentSvg.querySelector('image.repop-image');
						const pts = mskRepopIpadLandscapeLinePoints(
							containerRect,
							brainRect,
							ring,
							node,
							nodeRect
						);
						lineEndX = pts.lineEndX;
						lineEndY = pts.lineEndY;
						brainStartX = pts.brainStartX;
						brainStartY = pts.brainStartY;
					} catch (_) {}
				}

				// Calculate angle for rotation
				const angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
				const lineLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2);
				
				// Create image element for the line
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/Linje 2.webp');
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - repopLineHpx / 2));
				lineImage.setAttribute(
					'width',
					String(lineLength * repopLineLenScale)
				);
				lineImage.setAttribute('height', String(repopLineHpx));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none'); // Force stretching
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line', 'repop-brain-line');
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				
				currentSvg.appendChild(lineImage);
				console.log(`Line image created for REPOP BY DEPOP`);
				return; // Skip the hand-drawn line creation for REPOP BY DEPOP
			}
			
			// Special case: NATURLI' - render linje 7.webp asset line from brain center to node
			const nodeTextNaturli = node.textContent.trim();
			const nodeHrefNaturli = node.getAttribute('href') || '';
			if ((nodeHrefNaturli || '').toLowerCase().includes('naturli') || index === 2) {
				console.log(`✓ NATURLI (naturli*) detected at index ${index} - creating linje 7.webp asset line`);
				
				// Start from the center of the brain
				const brainCenterX = centerX;
				const brainCenterY = centerY;
				
				// Calculate end point - extend closer to/past the NATURLI' node
				const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
				const deltaX = nodeX - brainCenterX;
				const deltaY = nodeY - brainCenterY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
				// Small gap from node
				const tabGapDistance = nodeRadius * 0.1;
				const lineEndX = nodeX - (deltaX / distance) * tabGapDistance;
				const lineEndY = nodeY - (deltaY / distance) * tabGapDistance;
				
				// Add gap from brain center to make line shorter toward brain
				const brainGapDistance = nodeRadius * 0.4; // Gap from brain center
				const brainStartX = brainCenterX + (deltaX / distance) * brainGapDistance;
				const brainStartY = brainCenterY + (deltaY / distance) * brainGapDistance;
				
				// Calculate rotation and length for the image asset
				const angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
				const lineLength = Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2);
				
				console.log('NATURLI\' linje 7 details (from center):', { brainStartX, brainStartY, lineEndX, lineEndY, angle, lineLength });
				
				// Create image element for the line
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/linje 7.webp');
				lineImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'assets/linje 7.webp'); // xlink:href for compatibility
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - lineH(200) / 2));
				lineImage.setAttribute('width', lineLength * mindmapLineLenMul);
				lineImage.setAttribute('height', String(lineH(200)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none');
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
				lineImage.dataset.nodeIndex = String(index);
				lineImage.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				lineImage.style.pointerEvents = 'auto';
				lineImage.style.display = 'block';
				lineImage.style.visibility = 'visible';
				lineImage.style.imageRendering = 'crisp-edges';
				lineImage.style.filter = 'none';
				
				currentSvg.appendChild(lineImage);
				console.log(`✓ NATURLI' linje 7.webp asset line created and added to SVG`);
				return; // Skip the hand-drawn line creation for NATURLI'
			}
			
			// Special case: TWISTER - render linje 3.webp asset line from brain center to node
			const nodeTextTwister = node.textContent.trim();
			const nodeHrefTwister = node.getAttribute('href') || '';
			if (nodeTextTwister === 'TWISTER' || nodeHrefTwister.includes('twister')) {
				console.log(`✓ TWISTER detected at index ${index} - creating Linje 3.webp asset line`);
				
				// Start from outside the brain (add gap from brain center)
				const brainRadius = Math.min(brainRect.width, brainRect.height) / 2;
				const brainGapDistance = brainRadius * 0.45; // Start closer to brain (longer line)
				const deltaX = nodeX - centerX;
				const deltaY = nodeY - centerY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
				const brainStartX = centerX + (deltaX / distance) * brainGapDistance;
				const brainStartY = centerY + (deltaY / distance) * brainGapDistance - 30; // Move line up by 30px
				
				// Calculate end point - extend to/past the TWISTER node
				const nodeRadius = Math.min(nodeRect.width, nodeRect.height) / 2;
				// Extend past the node center for a longer line (længere ud mod TWISTER-boblen)
				let extensionAmount = nodeRadius * 1.82;
				/* Kort mobil-landscape: hjernen → TWISTER — lidt længere end default (afstemt — ikke for lang) */
				if (mskIsProjectsShortLandscapeViewport()) {
					extensionAmount = nodeRadius * 2.04 + 14;
				}
				/* Phone LS: forlæng yderligere kun mod Twister-cirklen */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					extensionAmount = nodeRadius * 0.78;
				}
				const lineEndX = nodeX + (deltaX / distance) * extensionAmount;
				const lineEndY = nodeY + (deltaY / distance) * extensionAmount - 30; // Move line up by 30px
				
				// Calculate rotation and length for the image asset
				const angle = Math.atan2(lineEndY - brainStartY, lineEndX - brainStartX) * 180 / Math.PI;
				let twShortLsSpokeBoost = mskIsProjectsShortLandscapeViewport() ? 1.1 : 1;
				if (mskIsProjectsPhoneLandscapeViewport()) twShortLsSpokeBoost = 0.92;
				const lineLength =
					Math.sqrt((lineEndX - brainStartX) ** 2 + (lineEndY - brainStartY) ** 2) *
					spokeLenMul *
					twShortLsSpokeBoost;
				
				console.log('TWISTER Linje 3 details (from center):', { brainStartX, brainStartY, lineEndX, lineEndY, angle, lineLength });
				
				// Create image element for the line
				const lineImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				lineImage.setAttribute('href', 'assets/linje 3.webp');
				lineImage.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'assets/linje 3.webp'); // xlink:href for compatibility
				lineImage.setAttribute('x', brainStartX);
				lineImage.setAttribute('y', String(brainStartY - lineH(600) / 2));
				lineImage.setAttribute('width', lineLength * mindmapLineLenMul * 1.06);
				lineImage.setAttribute('height', String(lineH(600)));
				lineImage.setAttribute('opacity', '1');
				lineImage.setAttribute('preserveAspectRatio', 'none');
				lineImage.setAttribute('transform', `rotate(${angle} ${brainStartX} ${brainStartY})`);
				lineImage.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
				lineImage.style.pointerEvents = 'auto';
				lineImage.style.display = 'block';
				lineImage.style.visibility = 'visible';
				lineImage.style.imageRendering = 'crisp-edges';
				lineImage.style.filter = 'none';
				
				currentSvg.appendChild(lineImage);
				console.log(`✓ TWISTER linje 3.webp asset line created and added to SVG`);
				return; // Skip the hand-drawn line creation for TWISTER
			}
			
			// BRAINFARTS is already handled earlier with linje 8.webp asset line
			
			// DISABLED: Only use asset images, no hand-drawn paths - but asset images are created above
			return;
			
			// Create curved path with gaps at both ends
			const pathData = `M${startX},${startY} Q${midX + randomOffsetX},${midY + randomOffsetY} ${endX},${endY}`;
			
			// Create multiple overlapping paths with different textures
			const textures = [
				{ filter: 'url(#charcoalTexture)', stroke: '#1a1a1a', width: '5', opacity: '0.4' },
				{ filter: 'url(#roughEdges)', stroke: '#2a2a2a', width: '3.5', opacity: '0.3' },
				{ filter: 'url(#grainyTexture)', stroke: '#333', width: '2.5', opacity: '0.25' },
				{ filter: 'none', stroke: '#1a1a1a', width: '4', opacity: '0.35' }
			];
			
			textures.forEach((texture, i) => {
				const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
				
				// Add slight variations to each path for more organic look
				const variationX = (Math.random() - 0.5) * 8;
				const variationY = (Math.random() - 0.5) * 8;
				const variedPathData = `M${startX + variationX},${startY + variationY} Q${midX + randomOffsetX + variationX},${midY + randomOffsetY + variationY} ${endX + variationX},${endY + variationY}`;
				
				path.setAttribute('d', variedPathData);
				path.setAttribute('stroke', texture.stroke);
				path.setAttribute('stroke-width', texture.width);
				path.setAttribute('opacity', texture.opacity);
				path.setAttribute('fill', 'none');
				path.setAttribute('stroke-linecap', 'round');
				path.setAttribute('stroke-linejoin', 'round');
				path.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
			path.dataset.nodeIndex = String(index);
			path.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				
				if (texture.filter !== 'none') {
					path.setAttribute('filter', texture.filter);
				}
				
				currentSvg.appendChild(path);
			});
			
			// Add additional rough texture layers
			for (let j = 0; j < 2; j++) {
				const roughPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
				const roughVariationX = (Math.random() - 0.5) * 15;
				const roughVariationY = (Math.random() - 0.5) * 15;
				const roughPathData = `M${startX + roughVariationX},${startY + roughVariationY} Q${midX + randomOffsetX + roughVariationX},${midY + randomOffsetY + roughVariationY} ${endX + roughVariationX},${endY + roughVariationY}`;
				
				roughPath.setAttribute('d', roughPathData);
				roughPath.setAttribute('stroke', j === 0 ? '#444' : '#555');
				roughPath.setAttribute('stroke-width', j === 0 ? '1.5' : '1');
				roughPath.setAttribute('opacity', j === 0 ? '0.2' : '0.15');
				roughPath.setAttribute('fill', 'none');
				roughPath.setAttribute('stroke-linecap', 'round');
				roughPath.setAttribute('stroke-linejoin', 'round');
				roughPath.setAttribute('filter', 'url(#roughEdges)');
				roughPath.classList.add('mindmap-line', 'dynamic-mindmap-line', 'mobile-mindmap-line');
			roughPath.dataset.nodeIndex = String(index);
			roughPath.dataset.nodeHref = (node.getAttribute('href') || '').toLowerCase();
				
				currentSvg.appendChild(roughPath);
			}
			
			console.log(`Hand-drawn line ${index} created to (${nodeX}, ${nodeY})`);
		});
		
		console.log('All hand-drawn lines created. SVG children:', currentSvg.children.length);
	}

	// Create hand-drawn circles around project tabs
		function createHandDrawnFrames(options) {
		const forceRedraw = !!(options && options.force);
		if (mskProjectsIpadLsKeepDrawnSpokes()) return;
		console.log('Creating hand-drawn circles...');
		
		const currentSvg = document.querySelector('.connecting-lines');
		const currentNodes = document.querySelectorAll('.project-node');
		const container = document.querySelector('.brainstorm-container');
		
		if (!currentSvg || !currentNodes.length || !container) {
			console.error('Missing elements for frame creation:', {currentSvg, currentNodes: currentNodes.length, container});
			return;
		}

		if (!forceRedraw && currentSvg.dataset.mskDynamicGraphicsBuilt === '1') {
			if (
				mskShouldUsePortraitHtmlRings() &&
				container.querySelectorAll('.msk-portrait-ring-overlay.hand-drawn-frame').length >=
					currentNodes.length
			) {
				return;
			}
			if (!mskShouldUsePortraitHtmlRings() && !mskProjectsMindmapNeedsGraphicRebuild()) return;
		}

		if (mskShouldUsePortraitHtmlRings()) {
			mskProjectsSyncLayoutBeforePaint();
			mskCreatePortraitGridRingOverlays();
			return;
		}

		try {
			container.querySelectorAll('.msk-portrait-ring-overlay').forEach((el) => {
				try {
					el.remove();
				} catch (_) {}
			});
		} catch (_) {}

		// Remove existing circles to avoid duplicates when this function runs again (e.g., on resize)
		const existingCircles = currentSvg.querySelectorAll('.hand-drawn-frame, [class*="hand-drawn"], .brainfarts-overlay, .brainfarts-ipad-construction-sign, image[href*="cirkel"], image[href*="circle"], image[xlink\\:href*="cirkel"], image[xlink\\:href*="circle"], image[href*="brainfarts"], image[href*="repop"], image[href*="kobajer"], image[href*="naturli"], image[href*="twister"], image[href*="durex"], image[href*="unge"], image[href*="ombygning"]');
		existingCircles.forEach(el => {
			// Only remove if it's a circle/frame element, not a line
			const href = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
			if (
				el.classList.contains('hand-drawn-frame') ||
				el.classList.contains('brainfarts-overlay') ||
				el.classList.contains('brainfarts-ipad-construction-sign') ||
				el.classList.contains('brainfarts-ipad-construction-wrap') ||
				href.includes('cirkel') ||
				href.includes('circle') ||
				href.includes('brainfarts') ||
				href.includes('ombygning') ||
				href.includes('repop') ||
				href.includes('kobajer') ||
				href.includes('naturli') ||
				href.includes('twister') ||
				href.includes('durex') ||
				href.includes('unge')
			) {
				el.remove();
			}
		});
		
		const containerRect = container.getBoundingClientRect();
		console.log('Container rect:', containerRect);
		mskProjectsSyncLayoutBeforePaint();
		const scale = 1;
		const s = (n) => n * scale;
		/* Kort landscape: ringe tæt på computer-proportion ift. titel */
		let assetS = 1;
		try {
			if (mskIsProjectsShortLandscapeViewport()) assetS = 0.7;
		} catch (_) {
			assetS = 1;
		}
		let portraitGridRingsEarly = false;
		try {
			portraitGridRingsEarly = mskIsProjectsPortraitGridRingsMode();
		} catch (_) {}
		function isProjectsPhoneLandscape() {
			try {
				const { w, h } = mskViewportSize();
				return w <= 640 && h < w;
			} catch (_) {
				return false;
			}
		}
		const landscapeMindmap =
			isProjectsPhoneLandscape() || mskIsProjectsShortLandscapeViewport();
		/** Projects på smal skærm (≤640px): Twister/Kø-Bajer lodrette ring-juster — portrait og phone landscape */
		function isProjectsPhoneWidth() {
			try {
				const iw = mskViewportSize().w || 0;
				if (!document.body || !document.body.classList.contains('projects-page')) return false;
				return iw <= 640;
			} catch (_) {
				return false;
			}
		}

		/** Desktop mindmap (matcher CSS min-width: 1025px): lidt større håndtegnede ringe — mobil uændret */
		function getProjectsDesktopRingMul() {
			try {
				const w = mskViewportSize().w || mskProjectsLayoutViewportBox().w || 0;
				if (w < 1025) return 1;
				if (mskIsProjectsShortLandscapeViewport()) return 1;
				if (mskIsProjectsTabletLandscapeViewport()) return 1.14;
				return 1.14;
			} catch (_) {
				return 1;
			}
		}
		const projectsDesktopRingMul = getProjectsDesktopRingMul();

		/** Portræt-grid (telefon + iPad): samme håndtegnede ringe — telefon skaleres med layoutW/768 */
		let portraitGridRings = false;
		let portraitRingScale = 1;
		try {
			portraitGridRings = mskIsProjectsPortraitGridRingsMode();
			if (portraitGridRings) portraitRingScale = mskProjectsPortraitReferenceScale();
		} catch (_) {}
		const ipadPortraitRings =
			portraitGridRings &&
			!mskIsProjectsPhonePortraitViewport() &&
			!document.documentElement.classList.contains('msk-projects-phone-portrait') &&
			(mskIsProjectsTabletPortraitViewport() ||
				document.documentElement.classList.contains('msk-projects-ipad-portrait'));
		const phonePortraitRings =
			portraitGridRings &&
			(mskIsProjectsPhonePortraitViewport() ||
				document.documentElement.classList.contains('msk-projects-phone-portrait'));
		const phoneRingMul = phonePortraitRings ? Math.max(0.72, portraitRingScale) : 1;
		function shrinkPhoneRing(w, h) {
			if (!phonePortraitRings || phoneRingMul >= 0.999) return [w, h];
			return [w * phoneRingMul, h * phoneRingMul];
		}

		/** iPad landskab: samme ring-tegning som computer (ingen ekstra tablet-multipliers) */
		const ipadLandscapeRings = false;

		/** iPad landskab: samme oval-proportion som computer */
		const ipadLsRingVertMul = 1;
		const pRing = portraitGridRings ? portraitRingScale : 1;
		const prs = (n) => n * pRing;

		currentNodes.forEach((node, index) => {
			// Used to map hover -> matching frame element
			node.dataset.nodeIndex = String(index);
			const nodeHref = (node.getAttribute('href') || '').toLowerCase();
			node.dataset.nodeHref = nodeHref;
			const targetHref = (node.getAttribute('href') || '').trim();

			function wireFrameNavigation(el) {
				try {
					if (!el || !targetHref) return;
					/* Brainfarts: samme som <a> — visuelt klikbar ring, men ingen navigation (under ombygning) */
					if (nodeHref.includes('brainfarts')) {
						el.style.pointerEvents = 'auto';
						el.style.cursor = 'not-allowed';
						el.addEventListener(
							'click',
							(e) => {
								if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
								try {
									e.preventDefault();
								} catch {}
								try {
									e.stopPropagation();
								} catch {}
							},
							true
						);
						return;
					}
					el.style.pointerEvents = 'auto';
					el.style.cursor = 'pointer';
					el.addEventListener(
						'click',
						(e) => {
							try {
								e.preventDefault();
							} catch {}
							try {
								e.stopPropagation();
							} catch {}
							try {
								e.stopImmediatePropagation();
							} catch {}
							window.location.href = targetHref;
						},
						true
					);
				} catch {}
			}

			const nodeRect = node.getBoundingClientRect();
			const nodeText = node.textContent.trim();

			const titleEl = node.querySelector('.project-node__title');
			const anchorCenterSvg = mskProjectsMindmapNodeCenterSvg(
				node,
				currentSvg,
				container,
				containerRect
			);
			const centerX = anchorCenterSvg.x;
			const centerY = anchorCenterSvg.y;

			console.log(`Processing node ${index}: "${nodeText}" at (${centerX}, ${centerY})`);
			
			// Special case: BRAINFARTS uses the image instead of hand-drawn circle
			// (Titles are often image-only; match href so we always use your asset.)
			if (nodeText === 'BRAINFARTS' || nodeHref.includes('brainfarts')) {
				console.log('Creating BRAINFARTS circle image...');
				/* Telefon-landskab: lidt bredere oval end computer-proportion */
				const brainfartsRingScale = 0.78;
				const bfShortLsStretchX = mskIsProjectsShortLandscapeViewport() ? 1.44 : 1;
				/* iPad portræt mindmap: ekstra vandret på ring + fill; rød linje sit eget step så den ikke vokser med.
				 * preserveAspectRatio none på <image> — ellers default "meet" bevarer billedformat og æter ikke bw/bh uafhængigt. */
				const bfIpadMulWRing = ipadPortraitRings ? 3.02 * pRing : 1;
				const bfIpadMulWLine = ipadPortraitRings ? 1.9 * pRing : 1;
				const bfIpadMulH = ipadPortraitRings ? 1.8 * pRing : 1;
				// Create an image element for BRAINFARTS
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/cirkel om brainfarts.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				/* Short LS: lidt mildere end fuld assetS så rød streg/titel ikke klippes */
				const bfAssetS = mskIsProjectsShortLandscapeViewport() ? Math.max(assetS, 0.88) : assetS;
				let bw =
					240 * brainfartsRingScale * projectsDesktopRingMul * bfShortLsStretchX * bfIpadMulWRing * bfAssetS;
				let bh = 200 * brainfartsRingScale * projectsDesktopRingMul * bfIpadMulH * bfAssetS;
				if (ipadLandscapeRings) bh *= ipadLsRingVertMul;
				[bw, bh] = shrinkPhoneRing(bw, bh);
				const bfDrawCy = centerY + (ipadLandscapeRings ? -s(2) : 0);
				image.setAttribute('x', String(centerX - bw / 2));
				image.setAttribute('y', String(bfDrawCy - bh / 2));
				image.setAttribute('width', String(bw));
				image.setAttribute('height', String(bh));
				image.setAttribute('preserveAspectRatio', 'none');
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.style.pointerEvents = 'auto'; // Make image visible
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'brainfarts-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				console.log('Creating BRAINFARTS circle image at:', centerX, centerY, 'with path:', imagePath);
				
				// No hover effect for BRAINFARTS - it should stay still when hovering

				// Purple fill behind the circle (hover)
				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				// Make it shorter on the RIGHT side only (keep left side roughly the same)
				// Achieved by shifting left and reducing rx by the same amount.
				fill.setAttribute('cx', String(centerX - 1)); // BRAINFARTS: slightly bigger on the left (right edge unchanged)
				let bfFillCy = bfDrawCy - 3;
				let bfFillRyMul = 1;
				try {
					const iwDesk = mskViewportSize().w || 0;
					if (
						iwDesk >= 1025 &&
						!mskIsProjectsShortLandscapeViewport() &&
						!ipadLandscapeRings &&
						!ipadPortraitRings
					) {
						bfFillCy = bfDrawCy;
						bfFillRyMul = 1.32;
					}
				} catch (_) {}
				fill.setAttribute('cy', String(bfFillCy));
				fill.setAttribute(
					'rx',
					String(
						(120 * 0.56 + 2) *
							brainfartsRingScale *
							projectsDesktopRingMul *
							bfShortLsStretchX *
							bfIpadMulWRing *
							bfAssetS
					)
				);
				fill.setAttribute(
					'ry',
					String(
						(100 * 0.56 - 1) *
							brainfartsRingScale *
							projectsDesktopRingMul *
							bfIpadMulH *
							bfFillRyMul *
							bfAssetS
					)
				);
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);
				
				currentSvg.appendChild(image);

				// "Under construction" red line through the circle (use provided asset)
				try {
					const lineImg = document.createElementNS('http://www.w3.org/2000/svg', 'image');
					const linePath = 'assets/rød linje.webp';
					lineImg.setAttributeNS('http://www.w3.org/1999/xlink', 'href', linePath);
					lineImg.setAttribute('href', linePath);
					lineImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', linePath);

					// Keep it smaller and within the circle-ish area (circle image is 240x200, scaled by brainfartsRingScale)
					const w =
						205 * brainfartsRingScale * projectsDesktopRingMul * bfShortLsStretchX * bfIpadMulWLine * bfAssetS;
					const h = 160 * brainfartsRingScale * projectsDesktopRingMul * bfIpadMulH * bfAssetS;
					lineImg.setAttribute('width', String(w));
					lineImg.setAttribute('height', String(h));
					// Place it so it goes from RIGHT side -> down to BOTTOM-LEFT
					lineImg.setAttribute('x', String(centerX - (w / 2) - 5 * brainfartsRingScale));
					lineImg.setAttribute('y', String(bfDrawCy - (h / 2) + 4 * brainfartsRingScale));
					lineImg.setAttribute('preserveAspectRatio', 'none');
					// Slightly see-through so it reads like drawn on paper
					lineImg.setAttribute('opacity', ipadLandscapeRings ? '0.9' : '0.78');
					// Diagonal "/" feel (top-right -> bottom-left)
					lineImg.setAttribute('transform', `rotate(-36 ${centerX} ${bfDrawCy})`);

					lineImg.style.pointerEvents = 'none';
					lineImg.style.display = 'block';
					lineImg.style.visibility = 'visible';
					lineImg.classList.add('brainfarts-overlay', 'brainfarts-construction-line');
					lineImg.dataset.nodeIndex = String(index);
					lineImg.dataset.nodeHref = nodeHref;
					currentSvg.appendChild(lineImg);
				} catch {}

				/* iPad landskab: desktop-skilt under cirklen (.brainfarts-build) — ikke SVG oven i titlen */

				console.log(`✓ BRAINFARTS circle image appended to SVG. SVG children count:`, currentSvg.children.length);
				wireFrameNavigation(image);
				return; // Skip the hand-drawn circle creation for BRAINFARTS
			}
			
			// Special case: REPOP BY DEPOP uses the image instead of hand-drawn circle
			if (nodeText === 'REPOP BY DEPOP' || nodeHref.includes('repop')) {
				console.log('Creating REPOP BY DEPOP circle image...');
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/circle around repop by depop.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				const repTitleEl = node.querySelector('.project-node__title');
				const repBadgeEl = node.querySelector('.kravling-nomineret-badge--inline');
				const repTitleRect = repTitleEl ? repTitleEl.getBoundingClientRect() : nodeRect;
				const repBadgeRect = repBadgeEl ? repBadgeEl.getBoundingClientRect() : null;
				let unionW = nodeRect.width;
				let unionH = nodeRect.height;
				let repCenterX = centerX;
				let repCenterY = centerY;
				try {
					if (repBadgeRect) {
						const left = Math.min(repTitleRect.left, repBadgeRect.left);
						const right = Math.max(repTitleRect.right, repBadgeRect.right);
						const top = Math.min(repTitleRect.top, repBadgeRect.top);
						const bottom = Math.max(repTitleRect.bottom, repBadgeRect.bottom);
						unionW = Math.max(1, right - left);
						unionH = Math.max(1, bottom - top);
						/* Phone LS: screen→local (fitX/fitY) så oval matcher 14 Pro Max ref på rigtig Safari */
						if (mskIsProjectsPhoneLandscapeViewport()) {
							const loc = mskPhoneLsClientSizeToLocal(unionW, unionH);
							unionW = loc.w;
							unionH = loc.h;
						}
						const unionCenter = svgCenterFromRect(
							currentSvg,
							{
								left,
								top,
								width: Math.max(1, right - left),
								height: Math.max(1, bottom - top),
							},
							containerRect
						);
						repCenterX = unionCenter.x;
						repCenterY = unionCenter.y;
					} else if (mskIsProjectsPhoneLandscapeViewport()) {
						const loc = mskPhoneLsClientSizeToLocal(unionW, unionH);
						unionW = loc.w;
						unionH = loc.h;
					}
				} catch {}
				if (ipadLandscapeRings) {
					repCenterY -= s(4);
				}

				let repopMul = 0.88;
				try {
					if (phonePortraitRings) repopMul = 0.8;
					else if (window.matchMedia && window.matchMedia('(orientation: portrait)').matches) {
						repopMul = 0.82;
						if (window.matchMedia('(max-width: 640px)').matches) repopMul = 0.93;
					}
					if (ipadPortraitRings) repopMul = Math.max(repopMul, 0.96);
					if (ipadLandscapeRings) repopMul = 0.96;
				} catch {}

				const baseW = s(380) * assetS;
				const baseH = s(landscapeMindmap ? 218 : 165) * assetS;
				let padXPx = landscapeMindmap ? 48 : 40;
				let padYPortrait = repBadgeRect ? 58 : 46;
				try {
					if (phonePortraitRings) {
						padXPx = 28;
						padYPortrait = repBadgeRect ? 36 : 28;
					} else if (window.matchMedia && window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches) {
						padXPx = Math.max(padXPx, 64);
						padYPortrait = repBadgeRect ? 92 : 72;
					}
					if (ipadPortraitRings) {
						padXPx = Math.max(padXPx, 80);
						padYPortrait = repBadgeRect ? Math.max(padYPortrait, 100) : Math.max(padYPortrait, 82);
					}
					if (ipadLandscapeRings) {
						padXPx = landscapeMindmap ? 48 : 40;
						padYPortrait = repBadgeRect ? 46 : 40;
					}
				} catch {}
				let padX = s(padXPx) * assetS;
				let padY =
					s(
						ipadLandscapeRings
							? padYPortrait
							: landscapeMindmap
								? 96
								: padYPortrait
					) * assetS;
				/* Phone LS: ekstra luft så titel ikke skærer oval-top (Safari fitY < DevTools) */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					padX = s(72) * assetS;
					padY = s(118) * assetS;
				}
				let w = Math.max(baseW, unionW + padX);
				let h = Math.max(baseH, unionH + padY);
				/* Kort mobil-landskab (fx iPhone XR 896×414): landscapeMindmap er true selv om w>640 — isProjectsPhoneLandscape() var false → ingen skalering */
				let repopLsMulW = 1;
				let repopLsMulH = 1;
				try {
					if (ipadLandscapeRings) {
						repopLsMulW = 1;
						repopLsMulH = 1;
					} else if (mskIsProjectsPhoneLandscapeViewport()) {
						/* Phone LS: større REPOP-cirkel (matcher større titel + Kravling) */
						repopLsMulW = 1.58;
						repopLsMulH = 1.36;
					} else if (
						landscapeMindmap &&
						window.matchMedia &&
						window.matchMedia('(orientation: landscape)').matches
					) {
						/* Kun bredere (ovalere) i kort mobil-landskab — ikke højere */
						repopLsMulW = 1.22;
						repopLsMulH = 1.14;
					}
				} catch {}
				w *= repopMul * repopLsMulW;
				h *= repopMul * repopLsMulH;
				w *= projectsDesktopRingMul;
				h *= projectsDesktopRingMul;
				/* Lidt bredere horizontalt (oval) — kun stretch på X, som NATURLI */
				let repopStretchX = phonePortraitRings ? 1.04 : 1.12;
				if (ipadPortraitRings) repopStretchX = 1.92 * pRing;
				else if (ipadLandscapeRings) repopStretchX = 1.12;
				else if (mskIsProjectsPhoneLandscapeViewport()) repopStretchX = 1.32;
				w *= repopStretchX;
				if (ipadLandscapeRings) {
					h *= ipadLsRingVertMul;
				}
				[w, h] = shrinkPhoneRing(w, h);

				/* Phone LS: vokse kun nedad — plads til Kravling; top-luft kommer fra client→local + padY */
				let repGrowDownPx = 0;
				if (mskIsProjectsPhoneLandscapeViewport()) {
					repGrowDownPx = Math.round(h * 0.1);
					h += repGrowDownPx;
				}
				const repImgCy = repCenterY + repGrowDownPx / 2;
				image.setAttribute('x', String(repCenterX - (w / 2) - s(-3)));
				image.setAttribute('y', String(repCenterY - h / 2 + repGrowDownPx / 2));
				image.setAttribute('width', String(w));
				image.setAttribute('height', String(h));
				image.setAttribute('preserveAspectRatio', 'none');
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.setAttribute('transform', `rotate(180 ${repCenterX} ${repImgCy})`);
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'repop-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				wireFrameNavigation(image);

				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				fill.setAttribute('cx', String(repCenterX - s(1)));
				let repFillCy = repCenterY - s(2) + repGrowDownPx / 2;
				try {
					const iwDesk = mskViewportSize().w || 0;
					if (
						iwDesk >= 1025 &&
						!mskIsProjectsShortLandscapeViewport() &&
						!ipadLandscapeRings &&
						!ipadPortraitRings
					) {
						repFillCy = repCenterY + s(8);
					}
				} catch (_) {}
				fill.setAttribute('cy', String(repFillCy));
				fill.setAttribute(
					'rx',
					String(
						((s(190) * 0.55 - s(7)) * assetS) *
							repopMul *
							repopLsMulW *
							projectsDesktopRingMul *
							repopStretchX
					)
				);
				fill.setAttribute('ry', String(((h / 2) * 0.68 - s(2)) * assetS));
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				console.log(`✓ REPOP BY DEPOP circle image appended to SVG`);
				return;
			}
			
			// Special case: KØ-BAJER uses the image instead of hand-drawn circle
			if (nodeText === 'KØ-BAJER' || nodeHref.includes('kobajer')) {
				console.log('Creating KØ-BAJER circle image...');
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/cirkel købajer.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				const kTitleEl = node.querySelector('.project-node__title');
				const kBadgeEl = node.querySelector('.kobajer-kravling-2024-badge--inline');
				const kTitleRect = kTitleEl ? kTitleEl.getBoundingClientRect() : nodeRect;
				const kBadgeRect = kBadgeEl ? kBadgeEl.getBoundingClientRect() : null;
				let unionW = nodeRect.width;
				let unionH = nodeRect.height;
				let kCenterX = centerX;
				let kCenterY = centerY;
				try {
					if (kBadgeRect) {
						const left = Math.min(kTitleRect.left, kBadgeRect.left);
						const right = Math.max(kTitleRect.right, kBadgeRect.right);
						const top = Math.min(kTitleRect.top, kBadgeRect.top);
						const bottom = Math.max(kTitleRect.bottom, kBadgeRect.bottom);
						unionW = Math.max(1, right - left);
						unionH = Math.max(1, bottom - top);
						/* Phone LS: screen→local så ring = 14 Pro Max på alle modeller */
						if (mskIsProjectsPhoneLandscapeViewport()) {
							const loc = mskPhoneLsClientSizeToLocal(unionW, unionH);
							unionW = loc.w;
							unionH = loc.h;
						}
						const unionCenter = svgCenterFromRect(
							currentSvg,
							{ left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) },
							containerRect
						);
						kCenterX = unionCenter.x;
						kCenterY = unionCenter.y;
					} else if (mskIsProjectsPhoneLandscapeViewport()) {
						const loc = mskPhoneLsClientSizeToLocal(unionW, unionH);
						unionW = loc.w;
						unionH = loc.h;
					}
				} catch {}

				const baseW = s(232) * assetS;
				const baseH = s(landscapeMindmap ? 292 : 232) * assetS;
				let padX = s(landscapeMindmap ? 92 : 80) * assetS;
				const padYPortrait = kBadgeRect ? 58 : 44;
				let padY = s(landscapeMindmap ? 124 : padYPortrait) * assetS;
				/* Phone LS: ekstra luft så titel+Kravling ikke skærer ovalkanten */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					padX = s(118) * assetS;
					padY = s(110) * assetS;
				}
				let w = Math.max(baseW, unionW + padX);
				let h = Math.max(baseH, unionH + padY);
				const kobajerRingScale = 0.78;
				const kobajerRingVertMul = isProjectsPhoneWidth()
					? (landscapeMindmap ? 0.84 : 0.74)
					: (landscapeMindmap ? 0.94 : 1);
				w *= kobajerRingScale;
				h *= kobajerRingScale * kobajerRingVertMul;
				/*
				 * Større ring i mobil/tablet landscape. Kun mskIsProjectsShortLandscapeViewport() rammer
				 * ikke hvis clientHeight > 520 (DevTools, Safari-chrome) — så brug layout-boks: bred > høj, w≤1024.
				 */
				let kobajerLandscapeBump = false;
				let kobajerPortraitPhoneBump = false;
				try {
					const { w: lw, h: lh } = mskProjectsLayoutViewportBox();
					kobajerLandscapeBump =
						lh < lw &&
						lw <= MSK_PROJECTS_LANDSCAPE_MAX_W &&
						lw >= 280 &&
						!ipadLandscapeRings;
					kobajerPortraitPhoneBump = lh >= lw && lw <= 640 && lw >= 280;
				} catch (_) {}
				if (kobajerLandscapeBump) {
					/* Telefon-landskab: ingen ekstra short-LS bump — ellers bliver ringen for stor ift. titel (desktop-look) */
					if (!mskIsProjectsShortLandscapeViewport()) {
						w *= 1.34;
						h *= 1.1;
					}
				} else if (kobajerPortraitPhoneBump && isProjectsPhoneWidth()) {
					w *= 1.22;
					h *= 1.16;
				}
				/* Portræt mindmap: bredere ring vandret (højde uændret) */
				try {
					if (ipadPortraitRings) {
						w *= 1 + (2.02 - 1) * pRing;
						h *= 1 + (1.48 - 1) * pRing;
					}
					if (ipadLandscapeRings) {
						w *= 1;
						h *= 1;
					}
				} catch (_) {}
				w *= projectsDesktopRingMul;
				h *= projectsDesktopRingMul;
				if (ipadLandscapeRings) h *= ipadLsRingVertMul;
				/* Phone LS: oval mere bred; clamp i REF-rum (ikke device innerWidth) */
				let kobajerGrowLeftPx = 0;
				if (mskIsProjectsPhoneLandscapeViewport()) {
					/* Lidt større end før p639, men under “for meget” */
					w *= 2.08;
					h *= 1.46;
					try {
						const maxW = Math.round(MSK_PHONE_LS_REF_W * 0.5);
						const maxH = Math.round(MSK_PHONE_LS_REF_H * 0.5);
						let sFit = 1;
						if (w > maxW) sFit = Math.min(sFit, maxW / w);
						if (h > maxH) sFit = Math.min(sFit, maxH / h);
						w = Math.round(w * sFit);
						h = Math.round(h * sFit);
					} catch (_) {}
					/* Ekstra bredde kun mod venstre hjørne (højre kant ca. uændret) */
					kobajerGrowLeftPx = Math.round(w * 0.06);
					w += kobajerGrowLeftPx;
				}
				[w, h] = shrinkPhoneRing(w, h);
				/* Telefon: ring midt på union (titel+Kravling) */
				const drawCy = mskIsProjectsPhoneLandscapeViewport()
					? kCenterY
					: isProjectsPhoneWidth()
						? kCenterY + s(4)
						: kCenterY;
				let drawCx = kCenterX;
				if (ipadLandscapeRings) drawCx -= s(14);
				/* Phone LS: skub ovalen venstre så væksten går ind i venstre hjørne */
				if (mskIsProjectsPhoneLandscapeViewport() && kobajerGrowLeftPx) {
					drawCx -= kobajerGrowLeftPx / 2;
				}
				/* Phone LS: oval midt på titel+Kravling (ingen dy-forskydning) */
				const kobajerCircleDy = mskIsProjectsPhoneLandscapeViewport() ? s(0) : s(10);
				const kobajerImgCy = drawCy + kobajerCircleDy;
				image.setAttribute('x', String(drawCx - (w / 2)));
				image.setAttribute('y', String(kobajerImgCy - (h / 2)));
				image.setAttribute('width', String(w));
				image.setAttribute('height', String(h));
				image.setAttribute('preserveAspectRatio', 'none');
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.setAttribute('transform', `rotate(180 ${drawCx} ${kobajerImgCy})`);
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'kobajer-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				wireFrameNavigation(image);

				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				fill.setAttribute('cx', String(drawCx));
				fill.setAttribute('cy', String(kobajerImgCy - s(1)));
				{
					const shortLs = mskIsProjectsShortLandscapeViewport();
					const rxMul = shortLs ? 0.59 : 0.56;
					/* Kort LS: højere cirkel → lidt større lodret fyld */
					const ryMul = shortLs ? 0.58 : 0.6;
					fill.setAttribute('rx', String(((w / 2) * rxMul) * assetS));
					fill.setAttribute('ry', String(((h / 2) * ryMul) * assetS));
				}
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				console.log(`✓ KØ-BAJER circle image appended to SVG`);
				return;
			}
			
			// Special case: NATURLI' uses the image instead of hand-drawn circle
			if (nodeHref.includes('naturli')) {
				console.log('Creating NATURLI (naturli*) circle image...');
				let naturliMul = 0.93;
				let portraitNaturli = false;
				try {
					const ih = mskViewportSize().h || 0;
					const iw = mskViewportSize().w || 1;
					const ctr = container && container.classList ? container : null;
					portraitNaturli =
						(ctr && ctr.classList.contains('projects-mindmap--portrait')) ||
						(window.matchMedia && window.matchMedia('(max-width: 640px)').matches && ih >= iw);
					/* Lille tekst-webp i CSS — ring større så der er luft omkring label */
					if (portraitNaturli) naturliMul = 0.88;
					if (ipadPortraitRings) naturliMul = Math.max(naturliMul, 0.98);
				} catch {}
				/* Kun desktop (min-width 1025): lidt mindre ring så den matcher mindre tekst-webp i CSS — ikke tablet/mobil */
				try {
					const iwDesk = mskViewportSize().w || 0;
					if (
						iwDesk >= 1025 &&
						!portraitNaturli &&
						!mskIsProjectsShortLandscapeViewport() &&
						!ipadLandscapeRings
					) {
						naturliMul *= 0.85;
					}
					if (ipadLandscapeRings) naturliMul *= 0.85;
				} catch {}
				/* Bredere horizontalt (apostrof + tekst inde i ringen) — kun stretch på X (nH uden stretch) */
				let naturliStretchX = 1.22;
				try {
					if (portraitNaturli && !mskIsProjectsShortLandscapeViewport()) naturliStretchX = 1.48;
					if (ipadPortraitRings) naturliStretchX = Math.max(naturliStretchX, 3.5 * pRing);
					else if (ipadLandscapeRings) naturliStretchX = 1.22 * 1.28;
				} catch {}
				/* Desktop: bredere oval (kun X) — ikke tablet/mobil */
				try {
					const iwWide = mskViewportSize().w || 0;
					if (
						iwWide >= 1025 &&
						!portraitNaturli &&
						!mskIsProjectsShortLandscapeViewport() &&
						!ipadLandscapeRings
					) {
						naturliStretchX *= 1.28;
					}
				} catch {}
				let naturliLsMulH = 1;
				let naturliLsMulW = 1;
				try {
					if (mskIsProjectsPhoneLandscapeViewport()) {
						/* Phone LS: større NATURLI’-oval (matcher større titel) */
						naturliLsMulW = 1.68;
						naturliLsMulH = 0.96;
						naturliStretchX *= 1.2;
					}
				} catch {}
				const nW =
					240 * naturliMul * projectsDesktopRingMul * naturliStretchX * naturliLsMulW * assetS;
				let nH = 140 * naturliMul * projectsDesktopRingMul * naturliLsMulH * assetS;
				if (ipadLandscapeRings) nH *= ipadLsRingVertMul;
				let [nWf, nHf] = shrinkPhoneRing(nW, nH);
				// Create an image element for NATURLI'
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/cirkel omkring naturli'.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				image.setAttribute('x', centerX - nWf / 2);
				image.setAttribute('y', centerY - nHf * (65 / 140));
				image.setAttribute('width', String(nWf));
				image.setAttribute('height', String(nHf));
				image.setAttribute('preserveAspectRatio', 'none'); // Prevent aspect ratio from scaling width
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.setAttribute('transform', `rotate(180 ${centerX} ${centerY})`);
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'naturli-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				
				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				// NATURLI': make the RIGHT side slightly smaller (keep left edge the same)
				fill.setAttribute('cx', String(centerX + 1));
				fill.setAttribute('cy', String(centerY - 1));
				fill.setAttribute(
					'rx',
					String(
						(120 * 0.5 - 2) *
							naturliMul *
							projectsDesktopRingMul *
							naturliStretchX *
							naturliLsMulW *
							assetS
					)
				);
				fill.setAttribute(
					'ry',
					String(70 * 0.66 * naturliMul * projectsDesktopRingMul * naturliLsMulH * assetS)
				);
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				wireFrameNavigation(image);
				console.log(`✓ NATURLI' circle image appended to SVG`);
				return; // Skip the hand-drawn circle creation for NATURLI'
			}
			
			// Special case: UNGE MOD UV uses the image instead of hand-drawn circle
			if (nodeText === 'UNGE MOD UV' || nodeHref.includes('unge-mod-uv')) {
				console.log('Creating UNGE MOD UV circle image...');
				// Create an image element for UNGE MOD UV
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/unge mod uv cirkel.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				let ungeMul = 1;
				try {
					const ih = mskViewportSize().h || 0;
					const iw = mskViewportSize().w || 1;
					const ctr = container && container.classList ? container : null;
					const portrait =
						(ctr && ctr.classList.contains('projects-mindmap--portrait')) ||
						(window.matchMedia && window.matchMedia('(max-width: 640px)').matches && ih >= iw);
					if (phonePortraitRings) ungeMul = 0.82;
					else if (portrait) ungeMul = 0.84;
					if (ipadPortraitRings) ungeMul = Math.max(ungeMul, 0.94);
					if (ipadLandscapeRings) ungeMul = 1;
				} catch {}
				let ungeStretchX = 1;
				let ungeLsMulH = 1;
				if (ipadPortraitRings) ungeStretchX = 1.82 * pRing;
				else if (ipadLandscapeRings) ungeStretchX = 1;
				else if (phonePortraitRings) {
					/* p820: phone PT — midt mellem p818/p819 (SVG-fallback; HTML-lock er primær) */
					ungeStretchX = 1.15;
				} else if (mskIsProjectsPhoneLandscapeViewport()) {
					/* Phone LS: større Unge mod UV-cirkel (matcher større titel) */
					ungeStretchX = 1.44;
					ungeLsMulH = 1.36;
				}
				let uw = 320 * ungeMul * projectsDesktopRingMul * ungeStretchX * assetS;
				let uh = 150 * ungeMul * projectsDesktopRingMul * ungeLsMulH * assetS;
				if (ipadLandscapeRings) uh *= ipadLsRingVertMul;
				[uw, uh] = shrinkPhoneRing(uw, uh);
				image.setAttribute('x', centerX - uw / 2);
				image.setAttribute('y', centerY - uh / 2);
				image.setAttribute('width', String(uw));
				image.setAttribute('height', String(uh));
				image.setAttribute('preserveAspectRatio', 'none'); // Allow independent width/height scaling
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'unge-mod-uv-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				
				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				fill.setAttribute('cx', String(centerX));
				fill.setAttribute('cy', String(centerY)); // UNGE MOD UV: keep centered
				fill.setAttribute('rx', String(160 * ungeMul * 0.54 * projectsDesktopRingMul * ungeStretchX * assetS)); // UNGE MOD UV: wider left+right
				fill.setAttribute('ry', String(75 * ungeMul * 0.51 * projectsDesktopRingMul * ungeLsMulH * assetS));  // UNGE MOD UV: slightly more top+bottom
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				wireFrameNavigation(image);
				console.log(`✓ UNGE MOD UV circle image appended to SVG`);
				return; // Skip the hand-drawn circle creation for UNGE MOD UV
			}
			
			// Special case: TWISTER uses the image instead of hand-drawn circle
			if (nodeText === 'TWISTER' || nodeHref.includes('twister')) {
				console.log('Creating TWISTER circle image...');
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/cirkel omkring twister.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				const isMobile = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
				const twTitleEl = node.querySelector('.project-node__title');
				const twBadgeEl = node.querySelector('.dandd-badge--inline');
				const twTitleRect = twTitleEl ? twTitleEl.getBoundingClientRect() : nodeRect;
				const twBadgeRect = twBadgeEl ? twBadgeEl.getBoundingClientRect() : null;
				let unionW = nodeRect.width;
				let unionH = nodeRect.height;
				let twCenterX = centerX;
				let twCenterY = centerY;
				try {
					/* Phone LS: ring om titlen (D&AD er absolute i CSS) — undgå kæmpe union der klippes i bunden */
					if (twBadgeRect && !mskIsProjectsPhoneLandscapeViewport()) {
						const left = Math.min(twTitleRect.left, twBadgeRect.left);
						const right = Math.max(twTitleRect.right, twBadgeRect.right);
						const top = Math.min(twTitleRect.top, twBadgeRect.top);
						const bottom = Math.max(twTitleRect.bottom, twBadgeRect.bottom);
						unionW = Math.max(1, right - left);
						unionH = Math.max(1, bottom - top);
						const unionCenter = svgCenterFromRect(
							currentSvg,
							{ left, top, width: unionW, height: unionH },
							containerRect
						);
						twCenterX = unionCenter.x;
						twCenterY = unionCenter.y;
					} else if (mskIsProjectsPhoneLandscapeViewport()) {
						/* Titel-mål i ref-canvas (ikke screen efter scale) */
						const titleLocal = mskPhoneLsClientSizeToLocal(
							twTitleRect.width || unionW,
							twTitleRect.height || unionH
						);
						unionW = titleLocal.w;
						unionH = titleLocal.h;
					}
				} catch {}
				const twUseLs = landscapeMindmap && !ipadLandscapeRings;
				const baseW = s(isMobile ? 380 : twUseLs ? 360 : 280) * assetS;
				const baseH = s(
					isMobile ? (landscapeMindmap ? 192 : 170) : twUseLs ? 188 : 120
				) * assetS;
				const padX = s(isMobile ? (landscapeMindmap ? 188 : 170) : twUseLs ? 132 : 90) * assetS;
				const padY = s(isMobile ? (landscapeMindmap ? 108 : 90) : twUseLs ? 108 : 44) * assetS;
				let w = Math.max(baseW, unionW + padX);
				let h = Math.max(baseH, unionH + padY);
				const twisterRingScale = 0.88;
				/* Portræt mobil: lidt højere oval (0.66 → 0.74); landscape uændret */
				const twisterRingVertMul = isProjectsPhoneWidth()
					? (landscapeMindmap ? 0.76 : 0.74)
					: (landscapeMindmap ? 0.92 : 1);
				w *= twisterRingScale;
				h *= twisterRingScale * twisterRingVertMul;
				/* Telefon-landskab: ingen short-LS ring-bump — titel skal fylde cirklen som på computer */
				w *= projectsDesktopRingMul;
				h *= projectsDesktopRingMul;
				if (ipadPortraitRings) {
					w *= 1 + (1.84 - 1) * pRing;
					h *= 1 + (1.52 - 1) * pRing;
				}
				if (ipadLandscapeRings) h *= ipadLsRingVertMul;
				/* Phone LS: højere oval så TWISTER og D&AD ikke overlapper */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					w *= 1.7;
					h *= 1.36;
				}
				/* Kun ring + fill (ikke tekst): skub ned; desktop har eget offset når landscapeMindmap er false */
				let circleDy = landscapeMindmap && !ipadLandscapeRings ? s(48) : s(20);
				if (ipadLandscapeRings) {
					circleDy = s(20);
				}
				/* Kort mobil-landscape: ringen op så titel midter i ovalen (som desktop) */
				if (mskIsProjectsShortLandscapeViewport()) {
					circleDy -= s(46);
				}
				/* Phone LS: mere op — ekstra højde foroven til titel, plads forneden til D&AD */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					circleDy = s(-12);
				}
				/* iPad portræt mindmap: ring + fill lidt op */
				if (ipadPortraitRings) {
					circleDy -= s(12);
				}
				[w, h] = shrinkPhoneRing(w, h);
				image.setAttribute('x', String(twCenterX - (w / 2)));
				image.setAttribute('y', String(twCenterY - (h / 2) + circleDy));
				image.setAttribute('width', String(w));
				image.setAttribute('height', String(h));
				image.setAttribute('preserveAspectRatio', 'none');
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'twister-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				wireFrameNavigation(image);

				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				fill.setAttribute('cx', String(twCenterX + s(4)));
				fill.setAttribute('cy', String(twCenterY - s(2) + circleDy));
				fill.setAttribute('rx', String((((w / 2) * 0.56 - s(4))) * assetS));
				fill.setAttribute('ry', String((((h / 2) * 0.68 - s(4))) * assetS));
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				console.log(`✓ TWISTER circle image appended to SVG`);
				try {
					mskApplyTwisterIpadLandscapeTitleNudge();
				} catch (_) {}
				return;
			}
			
			// Special case: BYENS LANDHANDEL uses the image instead of hand-drawn circle
			if (nodeText === 'Byens Landhandel' || nodeHref.includes('byens-landhandel')) {
				console.log('Creating Byens Landhandel circle image...');
				const byensLandhandelRingScale = 0.78;
				/* Bredere oval vandret (og lidt lavere lodret) end basis 440×170 */
				let byensStretchX = 1.22;
				let byensStretchY = 0.94;
				if (ipadPortraitRings) {
					byensStretchX = 1 + (2.55 - 1) * pRing;
					byensStretchY = 1 + (1.5 - 1) * pRing;
				} else if (ipadLandscapeRings) {
					byensStretchX = 1.22;
					byensStretchY = 0.94;
				}
				let byensMul = 1;
				/* Mobil portræt: gør ovalen smallere vandret (1.22+mul ellers for bred ift. skærm) — landscape/desktop uændret */
				let byensPortraitXNarrow = 1;
				try {
					const ih = mskViewportSize().h || 0;
					const iw = mskViewportSize().w || 1;
					const portrait =
						(container && container.classList && container.classList.contains('projects-mindmap--portrait')) ||
						(window.matchMedia && window.matchMedia('(max-width: 640px)').matches && ih >= iw);
					if (ipadPortraitRings) {
						byensMul = 1.06;
						byensPortraitXNarrow = 1;
					} else if (ipadLandscapeRings) {
						byensMul = 1;
						byensPortraitXNarrow = 1;
					} else if (portrait) {
						byensMul = 0.98;
						byensPortraitXNarrow = 0.7;
					}
				} catch {}
				let bw =
					440 *
					byensMul *
					byensLandhandelRingScale *
					projectsDesktopRingMul *
					byensStretchX *
					byensPortraitXNarrow *
					assetS;
				let bh =
					170 *
					byensMul *
					byensLandhandelRingScale *
					projectsDesktopRingMul *
					byensStretchY *
					assetS;
				if (ipadLandscapeRings) bh *= ipadLsRingVertMul;
				/* Phone LS: større oval så den større titel fylder */
				if (mskIsProjectsPhoneLandscapeViewport()) {
					bw *= 1.38;
					bh *= 1.28;
				}
				[bw, bh] = shrinkPhoneRing(bw, bh);
				/* Kun ring/fill — ikke noden (tekst forbliver) */
				const byensIpadDy = ipadPortraitRings ? -s(14) : ipadLandscapeRings ? -s(12) : 0;
				// Create an image element for BYENS LANDHANDEL
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/circle omkring byens landhandel.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				image.setAttribute('x', String(centerX - bw / 2));
				image.setAttribute('y', String(centerY - bh / 2 + byensIpadDy));
				image.setAttribute('width', String(bw));
				image.setAttribute('height', String(bh));
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.setAttribute('preserveAspectRatio', 'none'); // Force stretching
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'byens-landhandel-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				wireFrameNavigation(image);

				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				fill.setAttribute('cx', String(centerX));
				fill.setAttribute('cy', String(centerY - 2 + byensIpadDy));
				fill.setAttribute(
					'rx',
					String(
						(220 * 0.5 + 3) *
							byensMul *
							byensLandhandelRingScale *
							projectsDesktopRingMul *
							byensStretchX *
							byensPortraitXNarrow *
							assetS
					)
				);
				fill.setAttribute(
					'ry',
					String(
						(85 * 0.58 - 2) *
							byensMul *
							byensLandhandelRingScale *
							projectsDesktopRingMul *
							byensStretchY *
							assetS
					)
				);
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				console.log(`✓ BYENS LANDHANDEL circle image appended to SVG`);
				return; // Skip the hand-drawn circle creation for BYENS LANDHANDEL
			}
			
			// Special case: DUREX X GUESS WHO uses the image instead of hand-drawn circle
			if (nodeText === 'DUREX X GUESS WHO' || nodeHref.includes('durex')) {
				console.log('Creating DUREX X GUESS WHO circle image...');
				// Create an image element for DUREX X GUESS WHO
				const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
				const imagePath = "assets/circle omkring durex x guess who.webp";
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'href', imagePath);
				image.setAttribute('href', imagePath);
				image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', imagePath);
				let durexMul = 1;
				try {
					const ih = mskViewportSize().h || 0;
					const iw = mskViewportSize().w || 1;
					const ctr = container && container.classList ? container : null;
					const portrait =
						(ctr && ctr.classList.contains('projects-mindmap--portrait')) ||
						(window.matchMedia && window.matchMedia('(max-width: 640px)').matches && ih >= iw);
					/* Portræt: større ring vs. tekst så “GUESS WHO” m.m. sidder mere inde i cirklen */
					if (phonePortraitRings) durexMul = 0.82;
					else if (portrait) durexMul = 0.98;
				} catch {}
				durexMul *= phonePortraitRings ? 0.96 : 0.805; /* cirkel + fill matcher Durex tekst-asset + tab */
				let durexIpadMulW = 1;
				let durexIpadMulH = 1;
				if (ipadPortraitRings) {
					durexIpadMulW = 1 + (1.66 - 1) * pRing;
					durexIpadMulH = 1 + (1.84 - 1) * pRing;
				}
				let durexIpadLsMulW = 1;
				let durexIpadLsMulH = 1;
				if (ipadLandscapeRings) {
					durexIpadLsMulW = 1;
					durexIpadLsMulH = 1;
				} else if (mskIsProjectsPhoneLandscapeViewport()) {
					/* Phone LS: lidt større Durex-cirkel (under “for meget”) */
					durexIpadLsMulW = 1.5;
					durexIpadLsMulH = 1.39;
				}
				const durexIpadDy = ipadPortraitRings ? s(8) : 0;
				let dw =
					440 * durexMul * projectsDesktopRingMul * durexIpadMulW * durexIpadLsMulW * assetS;
				let dh =
					150 * durexMul * projectsDesktopRingMul * durexIpadMulH * durexIpadLsMulH * assetS;
				let durexGrowRightPx = 0;
				if (mskIsProjectsPhoneLandscapeViewport()) {
					/* Ekstra bredde kun mod højre (venstre kant ca. uændret) */
					durexGrowRightPx = Math.round(dw * 0.04);
					dw += durexGrowRightPx;
				}
				[dw, dh] = shrinkPhoneRing(dw, dh);
				const durexDrawCx = centerX + (durexGrowRightPx ? durexGrowRightPx / 2 : 0);
				image.setAttribute('x', String(durexDrawCx - dw / 2));
				image.setAttribute('y', String(centerY + durexIpadDy - dh / 2));
				image.setAttribute('width', String(dw));
				image.setAttribute('height', String(dh));
				image.setAttribute('opacity', '0.8');
				image.setAttribute('visibility', 'visible');
				image.setAttribute('preserveAspectRatio', 'none'); // Force stretching
				image.style.pointerEvents = 'auto';
				image.style.display = 'block';
				image.style.visibility = 'visible';
				image.style.opacity = '0.8';
				image.classList.add('hand-drawn-frame', 'durex-image');
				image.dataset.nodeIndex = String(index);
				image.dataset.nodeHref = nodeHref;
				wireFrameNavigation(image);

				const fill = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
				fill.setAttribute('cx', String(durexDrawCx));
				let durexCyOff = 3;
				try {
					if (window.matchMedia && window.matchMedia('(max-width: 640px) and (orientation: portrait)').matches) {
						durexCyOff = 0;
					}
				} catch {}
				fill.setAttribute('cy', String(centerY - durexCyOff + durexIpadDy));
				fill.setAttribute(
					'rx',
					String(
						(220 * durexMul * 0.55 * projectsDesktopRingMul * durexIpadMulW * durexIpadLsMulW +
							durexGrowRightPx / 2) *
							assetS
					)
				);
				fill.setAttribute(
					'ry',
					String(
						(75 * durexMul * 0.68 + 1) *
							projectsDesktopRingMul *
							durexIpadMulH *
							durexIpadLsMulH *
							assetS
					)
				);
				fill.setAttribute('fill', 'rgba(118, 75, 162, 0.42)');
				fill.classList.add('frame-fill');
				fill.dataset.nodeIndex = String(index);
				fill.dataset.nodeHref = nodeHref;
				const firstLine = currentSvg.querySelector('.mindmap-line');
				if (firstLine) currentSvg.insertBefore(fill, firstLine);
				else currentSvg.appendChild(fill);

				currentSvg.appendChild(image);
				console.log(`✓ DUREX X GUESS WHO circle image appended to SVG`);
				return; // Skip the hand-drawn circle creation for DUREX X GUESS WHO
			}
			
			// Create soft hand-drawn circle with smooth curves for other nodes
			let baseRadius = (50 + Math.random() * 30) * projectsDesktopRingMul; // 50-80px radius variation (normal size)
			
			const numPoints = 12 + Math.floor(Math.random() * 8); // 12-20 points for smoother curves
			let pathData = '';
			
			for (let p = 0; p < numPoints; p++) {
				const angle = (p / numPoints) * 2 * Math.PI;
				
				// Add gentle irregularity to the radius for each point
				const radiusVariation = (Math.random() - 0.5) * 10; // ±5px variation (normal)
				const angleVariation = (Math.random() - 0.5) * 0.2; // ±0.1 radians (normal)
				
				let currentRadius = baseRadius + radiusVariation;
				const currentAngle = angle + angleVariation;
				
				const x = centerX + Math.cos(currentAngle) * currentRadius;
				const y = centerY + Math.sin(currentAngle) * currentRadius;
				
				if (p === 0) {
					pathData += `M${x},${y}`;
				} else {
					// Use quadratic curves for smooth, soft transitions
					const prevAngle = ((p - 1) / numPoints) * 2 * Math.PI;
					const midAngle = (prevAngle + currentAngle) / 2;
					const controlRadius = baseRadius + (Math.random() - 0.5) * 8; // Control point radius
					const controlX = centerX + Math.cos(midAngle) * controlRadius;
					const controlY = centerY + Math.sin(midAngle) * controlRadius;
					pathData += ` Q${controlX},${controlY} ${x},${y}`;
				}
			}
			// Sometimes add a "tail" - like the person drew too fast and continued past the circle
			const hasTail = Math.random() < 0.4;
			
			if (hasTail) {
				// Don't close the circle, instead extend it with a tail well outside the circle
				const tailAngle = Math.random() * 2 * Math.PI; // Random direction for tails
				const tailLength = 40 + Math.random() * 40; // 40-80px tail length (much longer to go well outside)
				
				// Start the tail from the last point of the circle
				const lastAngle = ((numPoints - 1) / numPoints) * 2 * Math.PI;
				const lastX = centerX + Math.cos(lastAngle) * baseRadius;
				const lastY = centerY + Math.sin(lastAngle) * baseRadius;
				
				// Extend the tail well beyond the circle's edge - make it go much further out
				const tailEndX = lastX + Math.cos(tailAngle) * tailLength;
				const tailEndY = lastY + Math.sin(tailAngle) * tailLength;
				
				// Create a smooth curve for the tail that goes well outside the circle
				const tailControlX = lastX + Math.cos(tailAngle) * (tailLength * 0.6);
				const tailControlY = lastY + Math.sin(tailAngle) * (tailLength * 0.6);
				
				pathData += ` Q${tailControlX},${tailControlY} ${tailEndX},${tailEndY}`;
			} else {
				pathData += ' Z'; // Close the path normally
			}
			
			const circle = document.createElementNS('http://www.w3.org/2000/svg', 'path');
			circle.setAttribute('d', pathData);
			
			// Normal styling for other circles
			circle.setAttribute('stroke', '#2a2a2a'); // Softer color
			circle.setAttribute('stroke-width', 1.5 + Math.random() * 1.5); // 1.5-3px stroke width (thinner for softness)
			circle.setAttribute('opacity', 0.4 + Math.random() * 0.3); // 0.4-0.7 opacity (more visible)
			circle.setAttribute('fill', 'none');
			circle.setAttribute('fill-opacity', '0');
			circle.setAttribute('stroke-linecap', 'round');
			circle.setAttribute('stroke-linejoin', 'round');
			circle.setAttribute('filter', 'url(#charcoalTexture)');
			circle.classList.add('hand-drawn-frame');
			circle.dataset.nodeIndex = String(index);
			circle.dataset.nodeHref = nodeHref;
			
			// Fill version behind the stroke path (hover "fills out" the circle)
			const fillPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
			fillPath.setAttribute('d', pathData);
			fillPath.setAttribute('fill', 'rgba(118, 75, 162, 0.38)');
			fillPath.setAttribute('stroke', 'none');
			// Shrink fill so it sits inside the hand-drawn outline
			fillPath.setAttribute('transform', `translate(${centerX} ${centerY}) scale(0.70) translate(${-centerX} ${-centerY})`);
			fillPath.classList.add('frame-fill');
			fillPath.dataset.nodeIndex = String(index);
			fillPath.dataset.nodeHref = nodeHref;
			const firstLine = currentSvg.querySelector('.mindmap-line');
			if (firstLine) currentSvg.insertBefore(fillPath, firstLine);
			else currentSvg.appendChild(fillPath);
			
			currentSvg.appendChild(circle);
			wireFrameNavigation(fillPath);

			console.log(`Hand-drawn circle ${index} created for ${node.textContent.trim()}`);
		});
		
		console.log('All hand-drawn circles created. Total SVG children:', currentSvg.children.length);
		const allImages = currentSvg.querySelectorAll('image');
		console.log('Circle images in SVG:', allImages.length);
		
		// Verify each image is actually in the DOM and visible
		allImages.forEach((img, idx) => {
			const href = img.getAttribute('href') || img.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
			console.log(`Image ${idx}: href="${href}", x=${img.getAttribute('x')}, y=${img.getAttribute('y')}, width=${img.getAttribute('width')}, height=${img.getAttribute('height')}, opacity=${img.getAttribute('opacity')}`);
			console.log(`  - In DOM:`, img.parentNode === currentSvg);
			console.log(`  - Computed display:`, window.getComputedStyle(img).display);
			console.log(`  - Computed visibility:`, window.getComputedStyle(img).visibility);
		});

		mskSyncRepopBrainLineIpadLandscape();
		try {
			mskSyncByensBrainLineIpadLandscape();
		} catch (_) {}
		try {
			mskSyncBrainfartsBrainLineIpadLandscape();
		} catch (_) {}
		try {
			mskApplyUngeModUvIpadLandscapeTitleNudge();
		} catch (_) {}
		try {
			mskApplyDurexIpadLandscapeTitleNudge();
		} catch (_) {}
		try {
			mskApplyTwisterIpadLandscapeTitleNudge();
		} catch (_) {}
		try {
			mskSyncBrainfartsIpadConstructionSignOpacity();
		} catch (_) {}
	}


		// Mouse follow for pupils - ULTRA CONSERVATIVE fixed range
		function updatePupilPosition(e) {
			pupils.forEach(pupil => {
				const eye = pupil.parentElement;
				const eyeRect = eye.getBoundingClientRect();
				const eyeCenterX = eyeRect.left + eyeRect.width / 2;
				const eyeCenterY = eyeRect.top + eyeRect.height / 2;
				
				// FIXED small movement range - only 3 pixels maximum
				const maxMoveDistance = 3; // Fixed 3 pixel limit
				
				const deltaX = e.clientX - eyeCenterX;
				const deltaY = e.clientY - eyeCenterY;
				const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
				
				// ULTRA CONSERVATIVE - pupils can only move 3 pixels maximum
				let moveX, moveY;
				if (distance <= maxMoveDistance) {
					// Mouse is within tiny safe zone
					moveX = deltaX;
					moveY = deltaY;
				} else {
					// Mouse is outside tiny safe zone - constrain to 3 pixel edge
					const angle = Math.atan2(deltaY, deltaX);
					moveX = Math.cos(angle) * maxMoveDistance;
					moveY = Math.sin(angle) * maxMoveDistance;
				}
				
				// Apply movement with ULTRA CONSERVATIVE bounds
				pupil.style.transform = `translate(${moveX}px, ${moveY}px)`;
			});
		}

		// Node hover effects. Finger alene springer dem over.
		// Tablet med mus/trackpad (fx tastatur) skal have de samme animationer som computer.
		function mskProjectsMindmapHoverVisualsEnabled() {
			try {
				const html = document.documentElement;
				if (
					html.classList.contains('msk-projects-phone-portrait') ||
					html.classList.contains('msk-projects-phone-landscape') ||
					html.classList.contains('msk-projects-phone-aspect-ls') ||
					html.classList.contains('msk-projects-phone-aspect-pt')
				) {
					return false;
				}
				if (!window.matchMedia) return true;
				if (!window.matchMedia('(hover: none)').matches) return true;
				const iw = Math.round(window.innerWidth || 0);
				const ih = Math.round(window.innerHeight || 0);
				if (iw > 0 && ih > 0 && Math.max(iw, ih) <= 1024 && Math.min(iw, ih) <= 640) return false;
				const phone = window.matchMedia('(max-width: 640px)').matches;
				if (phone) return false;
				return window.matchMedia('(any-hover: hover)').matches;
			} catch (err) {
				return true;
			}
		}
		function mskMindmapHoverFromPointer(e) {
			if (e && e.pointerType === 'touch') return false;
			return mskProjectsMindmapHoverVisualsEnabled();
		}

		nodes.forEach(node => {
			// BRAINFARTS is "under construction" on the Projects page: keep hover animations,
			// but prevent navigation so it is not clickable.
			node.addEventListener('click', function(e) {
				const href = (this.getAttribute('href') || '').toLowerCase();
				if (!href.includes('brainfarts')) return;
				// Allow normal browser behaviors (new tab, etc.)
				if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
				e.preventDefault();
				e.stopPropagation();
			});

			node.addEventListener('pointerenter', function(e) {
				if (!mskMindmapHoverFromPointer(e)) return;
				const href = (this.getAttribute('href') || '').toLowerCase();
				const hoverKey = ((this.dataset && this.dataset.hoverKey) ? this.dataset.hoverKey : href).toLowerCase();
				console.log('Hovering over:', href, 'hoverKey:', hoverKey);

				// TWISTER hover: spark animation over D&AD logo
				const badge = document.querySelector('.dandd-badge:not(.dandd-badge--inline)');
				if (badge) {
					if (hoverKey.includes('twister')) badge.classList.add('is-sparking');
					else badge.classList.remove('is-sparking');
				}

				// REPOP hover: star-burst animation over the Kravlinprisen text
				const kravlingBadge = document.querySelector('.kravling-nomineret-badge');
				if (kravlingBadge) {
					if (hoverKey.includes('repop')) kravlingBadge.classList.add('is-sparking');
					else kravlingBadge.classList.remove('is-sparking');
				}

				// KØ-BAJER hover: charcoal ray animation over the Kravlingprisen 2024 badge
				const kobajerKravling2024 = document.querySelector('.kobajer-kravling-2024-badge');
				if (kobajerKravling2024) {
					if (hoverKey.includes('kobajer')) kobajerKravling2024.classList.add('is-sparking');
					else kobajerKravling2024.classList.remove('is-sparking');
				}

				// Brain blush should appear ONLY when hovering BRAINFARTS
				if (brain) {
					if (hoverKey.includes('brainfarts')) brain.classList.add('is-blushing');
					else brain.classList.remove('is-blushing');
				}
				// Brain should fart ONLY when hovering BRAINFARTS
				if (hoverKey.includes('brainfarts')) startBrainFart();
				else stopBrainFart();

				// Make it clear the tab is clickable: pulse the matching hand-drawn circle frame
				const container = document.querySelector('.brainstorm-container');
				const currentSvg = document.querySelector('.connecting-lines');
				const idx = this.dataset.nodeIndex;
				const nodeHref = (this.dataset.nodeHref || href).toLowerCase();
				const frame =
					(container &&
						nodeHref &&
						container.querySelector(
							`.msk-portrait-ring-overlay.hand-drawn-frame[data-node-href="${nodeHref}"]`
						)) ||
					(currentSvg &&
						nodeHref &&
						currentSvg.querySelector(`.hand-drawn-frame[data-node-href="${nodeHref}"]`)) ||
					(container &&
						idx &&
						container.querySelector(
							`.msk-portrait-ring-overlay.hand-drawn-frame[data-node-index="${idx}"]`
						)) ||
					(currentSvg && idx && currentSvg.querySelector(`.hand-drawn-frame[data-node-index="${idx}"]`));
				const fill =
					(currentSvg && nodeHref && currentSvg.querySelector(`.frame-fill[data-node-href="${nodeHref}"]`)) ||
					(currentSvg && idx && currentSvg.querySelector(`.frame-fill[data-node-index="${idx}"]`));
				const line =
					(currentSvg && nodeHref && currentSvg.querySelector(`.mindmap-line[data-node-href="${nodeHref}"]`)) ||
					(currentSvg && idx && currentSvg.querySelector(`.mindmap-line[data-node-index="${idx}"]`));

				if (fill) fill.classList.add('is-hovered');

				if (frame) {
					frame.classList.add('is-hovered');
					// Extra explicit inline styling so the purple highlight shows even if CSS is overridden
					frame.style.opacity = '1';
					frame.style.filter = 'drop-shadow(0 0 16px rgba(118, 75, 162, 0.65)) drop-shadow(0 0 28px rgba(102, 126, 234, 0.55)) drop-shadow(0 10px 18px rgba(0,0,0,0.22)) brightness(1.08)';
				}

				// Ensure the hovered line is visually complete (above the purple fill ellipse).
				// Durex: ikke flyt linjen til slutningen — så ligger linje 6 under cirkel-asset (appendChild ellers mal ovenpå ringen).
				if (line && line.parentNode === currentSvg && !hoverKey.includes('durex')) {
					currentSvg.appendChild(line);
				}
				const condomAsset = document.querySelector('.condom-asset');
				const kornAsset = document.querySelector('.korn-asset');
				const kasketAsset = document.querySelector('.kasket-asset');
				const oldaseAsset = document.querySelector('.oldase-asset');
				const naturliAsset = document.querySelector('.naturli-asset');
				const dropsAsset = document.querySelector('.naturli-drops-asset');
				const twisterAsset = document.querySelector('.twister-asset');
				const ungeModUvAsset = document.querySelector('.unge-mod-uv-asset');
				
				// Different expressions and assets for different projects
				if (hoverKey.includes('durex')) {
					// Durex - show condom asset
					console.log('Durex hover detected, showing condom asset');
					if (condomAsset) {
						condomAsset.style.display = 'block';
						condomAsset.style.animation = 'condomAppear 0.5s ease-in-out forwards';
						console.log('Condom asset should be visible now');
					} else {
						console.log('Condom asset not found');
					}
				} else if (hoverKey.includes('byens-landhandel')) {
					// Byens Landhandel - show korn asset
					if (kornAsset) {
						kornAsset.style.display = 'block';
						kornAsset.style.opacity = '1';
						kornAsset.style.animation = 'kornRotateOnce 1.1s ease-in-out forwards';
					}
				} else if (hoverKey.includes('repop')) {
					// Repop - show kasket asset
					if (kasketAsset) {
						kasketAsset.style.display = 'block';
						kasketAsset.style.animation = 'kasketFall 0.8s ease-in-out forwards';
					}
				} else if (hoverKey.includes('kobajer')) {
					// Købajer - show øldåse asset
					if (oldaseAsset) {
						oldaseAsset.style.display = 'block';
						oldaseAsset.style.animation = 'oldaseAppear 0.5s ease-in-out forwards';
					}
				} else if (hoverKey.includes('naturli')) {
					// Naturli' - show bottle and drops
					if (naturliAsset) {
						naturliAsset.style.display = 'block';
						// Restart animation reliably on repeated hovers
						naturliAsset.style.animation = 'none';
						// Force reflow
						void naturliAsset.offsetHeight;
						naturliAsset.style.animation = 'naturliSqueeze3 2.2s ease-in-out forwards';
					}
					if (dropsAsset) {
						dropsAsset.style.display = 'block';
						// Restart animation reliably on repeated hovers
						dropsAsset.style.animation = 'none';
						// Force reflow
						void dropsAsset.offsetHeight;
						dropsAsset.style.animation = 'naturliDropsBurst3 2.2s ease-in-out forwards';
					}
				} else if (hoverKey.includes('twister')) {
					// Twister - show twister asset
					if (twisterAsset) {
						twisterAsset.style.display = 'block';
						twisterAsset.style.animation = 'twisterAppear 0.5s ease-in-out forwards';
					}
					// Tongue lick: left->right OVER icecream, then right->left UNDER icecream
					if (brain) {
						brain.dataset.twisterTongueActive = '1';
						startTwisterTongue();
					}
					// Playful expression
					if (mouth) {
						mouth.setAttribute('d', 'M35,58 Q50,63 65,58');
					}
				} else if (hoverKey.includes('unge-mod-uv')) {
					// Unge mod UV - show asset
					if (ungeModUvAsset) {
						ungeModUvAsset.style.display = 'block';
						ungeModUvAsset.style.animation = 'ungeModUvAppear 0.5s ease-in-out forwards';
					}
					// Happy expression
					if (mouth) {
						mouth.setAttribute('d', 'M35,58 Q50,65 65,58');
					}
				} else if (hoverKey.includes('brainfarts') || hoverKey.includes('project1')) {
					if (mouth) {
						mouth.setAttribute('d', 'M35,58 Q50,55 65,58');
						mouth.setAttribute('fill', 'transparent');
					}
				}
			});

			node.addEventListener('pointerleave', function(e) {
				if (e && e.pointerType === 'touch') return;
				if (!mskProjectsMindmapHoverVisualsEnabled()) return;
				const href = this.getAttribute('href');
				const container = document.querySelector('.brainstorm-container');
				const currentSvg = document.querySelector('.connecting-lines');
				const idx = this.dataset.nodeIndex;
				const nodeHref = (this.dataset.nodeHref || (href || '')).toLowerCase();
				const frame =
					(container &&
						nodeHref &&
						container.querySelector(
							`.msk-portrait-ring-overlay.hand-drawn-frame[data-node-href="${nodeHref}"]`
						)) ||
					(currentSvg &&
						nodeHref &&
						currentSvg.querySelector(`.hand-drawn-frame[data-node-href="${nodeHref}"]`)) ||
					(container &&
						idx &&
						container.querySelector(
							`.msk-portrait-ring-overlay.hand-drawn-frame[data-node-index="${idx}"]`
						)) ||
					(currentSvg && idx && currentSvg.querySelector(`.hand-drawn-frame[data-node-index="${idx}"]`));
				const fill =
					(currentSvg && nodeHref && currentSvg.querySelector(`.frame-fill[data-node-href="${nodeHref}"]`)) ||
					(currentSvg && idx && currentSvg.querySelector(`.frame-fill[data-node-index="${idx}"]`));

				if (fill) fill.classList.remove('is-hovered');

				if (frame) {
					frame.classList.remove('is-hovered');
					frame.style.filter = '';
					frame.style.opacity = '';
				}

				// Hide brain blush when leaving any tab
				if (brain) brain.classList.remove('is-blushing');
				// Stop farting when leaving
				stopBrainFart();
				// Stop D&AD sparks when leaving
				const badge = document.querySelector('.dandd-badge:not(.dandd-badge--inline)');
				if (badge) badge.classList.remove('is-sparking');
				// Stop Kravling stars when leaving
				const kravlingBadge = document.querySelector('.kravling-nomineret-badge');
				if (kravlingBadge) kravlingBadge.classList.remove('is-sparking');
				// Stop KØ-BAJER Kravling 2024 charcoal rays when leaving
				const kobajerKravling2024 = document.querySelector('.kobajer-kravling-2024-badge');
				if (kobajerKravling2024) kobajerKravling2024.classList.remove('is-sparking');
				// Stop Twister tongue on leave
				stopTwisterTongue();
				const condomAsset = document.querySelector('.condom-asset');
				const kornAsset = document.querySelector('.korn-asset');
				const kasketAsset = document.querySelector('.kasket-asset');
				const oldaseAsset = document.querySelector('.oldase-asset');
				const naturliAsset = document.querySelector('.naturli-asset');
				const dropsAsset = document.querySelector('.naturli-drops-asset');
				const twisterAsset = document.querySelector('.twister-asset');
				const ungeModUvAsset = document.querySelector('.unge-mod-uv-asset');
				
				// Hide all assets
				[condomAsset, kornAsset, kasketAsset, oldaseAsset, naturliAsset, dropsAsset, twisterAsset, ungeModUvAsset].forEach(asset => {
					if (asset) {
						asset.style.display = 'none';
						asset.style.animation = 'none';
					}
				});
				
				// Reset to normal expression
				if (mouth) {
					mouth.setAttribute('d', 'M38,58 Q50,61 62,58');
					mouth.setAttribute('fill', 'transparent');
				}
			});
		});

		// Initialize
		// The red dots should look like the brain is blushing, so render them on the brain itself.
		createBrainBlush();
		createAssets();
		createTwisterTongues();

		// Ensure nodes are placed before drawing lines/frames.
		mskApplyProjectsPortraitPhoneCanvasStyles();
		positionNodesPerfectCircle();
		refreshProjectsMindmapStandaloneExtras();
		mskEnsureProjectsPortraitSvgBox();

		let mskPortraitPaintRetryCount = 0;
		let mskLandscapePaintRetryCount = 0;

		function paintProjectsMindmapGraphics(force) {
			if (mskProjectsIpadLsKeepDrawnSpokes()) {
				try {
					if (
						document.documentElement.classList.contains('msk-projects-ipad-landscape') &&
						document.documentElement.dataset.mskMindmapRevealed !== '1'
					) {
						if (mskProjectsIpadLsReadyToReveal() || mskLandscapePaintRetryCount >= 10) {
							mskProjectsMindmapReveal();
						} else {
							mskLandscapePaintRetryCount += 1;
							requestAnimationFrame(() => {
								requestAnimationFrame(() => {
									try {
										paintProjectsMindmapGraphics(false);
									} catch (_) {}
								});
							});
						}
					}
				} catch (_) {}
				return;
			}
			const redrawOpts = { force: !!force };
			if (force) {
				try {
					const svg = document.querySelector('.connecting-lines');
					if (svg) delete svg.dataset.mskDynamicGraphicsBuilt;
				} catch (_) {}
			}
			mskProjectsSyncLayoutBeforePaint();
			try {
				mskEnsureDandDPhoneLandscapeInlineBadge();
			} catch (_) {}
			try {
				mskEnsureKobajerPhoneLandscapeInlineBadge();
			} catch (_) {}
			mskPaintProjectsMindmapLinesAndFrames(redrawOpts);
			mskProjectsMindmapMarkGraphicsBuilt();
			try {
				if (
					mskIsProjectsPortraitTouchGridMode() &&
					!mskProjectsMindmapPortraitFramesReady() &&
					mskPortraitPaintRetryCount < 8
				) {
					mskPortraitPaintRetryCount += 1;
					requestAnimationFrame(() => {
						requestAnimationFrame(() => {
							try {
								positionNodesPerfectCircle();
								mskProjectsSyncLayoutBeforePaint();
								paintProjectsMindmapGraphics(true);
							} catch (_) {}
						});
					});
				} else if (
					(document.documentElement.classList.contains('msk-projects-ipad-landscape') ||
						mskIsProjectsTabletLandscapeViewport()) &&
					!mskProjectsIpadLsReadyToReveal() &&
					mskLandscapePaintRetryCount < 10 &&
					document.documentElement.dataset.mskMindmapRevealed !== '1'
				) {
					mskLandscapePaintRetryCount += 1;
					requestAnimationFrame(() => {
						requestAnimationFrame(() => {
							try {
								positionNodesPerfectCircle();
								mskProjectsSyncLayoutBeforePaint();
								paintProjectsMindmapGraphics(true);
								if (mskProjectsIpadLsReadyToReveal()) {
									mskProjectsMindmapReveal();
								}
							} catch (_) {}
						});
					});
				} else if (
					document.documentElement.classList.contains('msk-projects-ipad-landscape') &&
					document.documentElement.dataset.mskMindmapRevealed !== '1' &&
					(mskProjectsIpadLsReadyToReveal() || mskLandscapePaintRetryCount >= 10)
				) {
					mskProjectsMindmapReveal();
				}
			} catch (_) {}
		}

		try {
			paintProjectsMindmapGraphics(true);
		} catch (paintErr) {
			try {
				console.error('Projects mindmap paint failed:', paintErr);
			} catch (_) {}
		}

		// Create hand-drawn frames around project tabs
		try {
			positionBrainfartsBuildNote();
			try {
				mskApplyBrainfartsIpadLandscapeConstructionSign();
				mskSyncBrainfartsIpadConstructionSignOpacity();
			} catch (_) {}
		} finally {
			mskApplyProjectsPortraitPhoneCanvasStyles();
			try {
				if (
					document.documentElement.classList.contains('msk-projects-ipad-landscape') &&
					!mskProjectsIpadLsReadyToReveal()
				) {
					/* Vent med at vise — ellers hopper stregerne mens billeder loader. */
				} else {
					mskProjectsMindmapReveal();
				}
			} catch (_) {
				mskProjectsMindmapReveal();
			}
			try {
				if (mskIsProjectsPortraitTouchGridMode()) {
					window.scrollTo(0, 0);
					requestAnimationFrame(() => {
						requestAnimationFrame(() => {
							try {
								positionNodesPerfectCircle();
								refreshProjectsMindmapStandaloneExtras();
								mskEnsureProjectsPortraitSvgBox();
								paintProjectsMindmapGraphics(true);
								positionBrainfartsBuildNote();
							} catch (_) {}
						});
					});
				}
			} catch (_) {}
		}

		document.addEventListener('mousemove', updatePupilPosition);

		function runProjectsMindmapLayoutTick(force) {
			const execProjectsMindmapLayoutTick = () => {
					try {
						const alreadyPainted = document.documentElement.classList.contains(
							'msk-projects-mindmap-painted'
						);
						const ipadLs = document.documentElement.classList.contains(
							'msk-projects-ipad-landscape'
						);
						if (ipadLs && mskProjectsIpadLsKeepDrawnSpokes()) {
							let titlesInPlace = true;
							try {
								const tw = document.querySelector(
									'.brainstorm-container a.project-node[href*="twister"]'
								);
								const tr = tw && tw.getBoundingClientRect();
								if (!tr || tr.width < 20 || tr.top < 80 || tr.left < 40) titlesInPlace = false;
							} catch (_) {
								titlesInPlace = false;
							}
							if (titlesInPlace) {
								if (
									document.documentElement.dataset.mskMindmapRevealed !== '1' &&
									mskProjectsIpadLsReadyToReveal()
								) {
									mskProjectsMindmapReveal();
								}
								return;
							}
							try {
								window.__mskProjectsBypassSpokeFreeze = true;
								window.__mskProjectsForceLayout = true;
							} catch (_) {}
						}
						const sizeChanged = !!mskProjectsMindmapLayoutResizeMeaningful(false);
						let layoutChanged = !!(sizeChanged || (force && !alreadyPainted));
						let phoneOrient = false;
						try {
							phoneOrient = !!(
								document.documentElement.classList.contains('msk-projects-phone-landscape') ||
								document.documentElement.classList.contains('msk-projects-phone-portrait') ||
								(typeof mskIsProjectsPhoneLandscapeViewport === 'function' &&
									mskIsProjectsPhoneLandscapeViewport()) ||
								(typeof mskIsProjectsPhonePortraitViewport === 'function' &&
									mskIsProjectsPhonePortraitViewport())
							);
						} catch (_) {
							phoneOrient = false;
						}
						try {
							if (window.__mskProjectsForceLayout) {
								layoutChanged = true;
								window.__mskProjectsForceLayout = false;
								mskProjectsMindmapLastLayoutIw = -1;
								mskProjectsMindmapLastLayoutIh = -1;
							}
						} catch (_) {}
						/*
						 * Telefon rotation: force=true SKAL genplacere + genopbygge streger.
						 * Clear sletter .dynamic-mindmap-line; (force && !alreadyPainted) early-return
						 * lod dem mangle (LS→portræt uden linjer, portræt→LS kun REPOP/NATURLI).
						 */
						if (force && phoneOrient) {
							layoutChanged = true;
							try {
								mskProjectsMindmapLastLayoutIw = -1;
								mskProjectsMindmapLastLayoutIh = -1;
							} catch (_) {}
						}
						try {
							if (phoneOrient) {
								const nodes = document.querySelectorAll('.brainstorm-container a.project-node');
								let missingLeft = false;
								nodes.forEach((n) => {
									if (!n.style.left) missingLeft = true;
								});
								const svg = document.querySelector('.connecting-lines');
								const dyn = svg
									? svg.querySelectorAll(
											'image.dynamic-mindmap-line, .dynamic-mindmap-line, .msk-portrait-ring-overlay'
										).length
									: 0;
								if (missingLeft || nodes.length === 0 || dyn < 4) {
									layoutChanged = true;
									try {
										mskProjectsMindmapLastLayoutIw = -1;
										mskProjectsMindmapLastLayoutIh = -1;
									} catch (_) {}
								}
							}
						} catch (_) {}
						try {
							if (ipadLs && document.documentElement.dataset.mskMindmapRevealed !== '1') {
								layoutChanged = true;
							}
						} catch (_) {}
						try {
							if (alreadyPainted && !layoutChanged && ipadLs) {
								const tw = document.querySelector(
									'.brainstorm-container a.project-node[href*="twister"]'
								);
								const tr = tw && tw.getBoundingClientRect();
								if (!tr || tr.top < 80 || tr.left < 40) layoutChanged = true;
							}
						} catch (_) {}
						/* iPad landskab: efter første maling — freeze eger/pile (ingen alignment-redraw). */
						if (alreadyPainted && ipadLs && !layoutChanged) return;
						const needsGraphics =
							layoutChanged ||
							(!ipadLs && mskProjectsMindmapNeedsGraphicRebuild()) ||
							(force && mskIsProjectsPortraitTouchGridMode()) ||
							(force && ipadLs && !alreadyPainted) ||
							(force && phoneOrient);
						if (!layoutChanged && !needsGraphics && alreadyPainted) return;

						if (layoutChanged) {
							positionNodesPerfectCircle();
						}
						refreshProjectsMindmapStandaloneExtras();
						mskApplyProjectsPortraitPhoneCanvasStyles();
						mskProjectsSyncLayoutBeforePaint();
						if (needsGraphics) {
							const redrawOpts = { force: true };
							try {
								const svg = document.querySelector('.connecting-lines');
								if (svg) delete svg.dataset.mskDynamicGraphicsBuilt;
							} catch (_) {}
							mskPaintProjectsMindmapLinesAndFrames(redrawOpts);
							mskProjectsMindmapMarkGraphicsBuilt();
						}
						positionBrainfartsBuildNote();
						try {
							mskApplyBrainfartsIpadLandscapeConstructionSign();
							mskSyncBrainfartsIpadConstructionSignOpacity();
						} catch (_) {}
						const lv = mskProjectsLayoutViewportBox();
						mskProjectsMindmapLastLayoutIw = lv.w;
						mskProjectsMindmapLastLayoutIh = lv.h;
					} catch {} finally {
						try {
							window.__mskProjectsBypassSpokeFreeze = false;
						} catch (_) {}
					}
			};
			if (window.__mskProjectsRelayoutNow) {
				try {
					window.__mskProjectsRelayoutNow = false;
				} catch (_) {}
				execProjectsMindmapLayoutTick();
				return;
			}
			requestAnimationFrame(() => {
				requestAnimationFrame(execProjectsMindmapLayoutTick);
			});
		}

		function refreshProjectsMindmapLayout() {
			/* Samle burst (resize + flere inner*-flap) — undgå at fjerne alle .dynamic-mindmap-line flere gange i træk */
			try {
				/* Viewport-flip: skjul før debounce-layout (ellers flash sideværts portræt). */
				const root = document.documentElement;
				const iw = window.innerWidth || 0;
				const ih = window.innerHeight || 0;
				const wide = iw > ih + 16;
				const tall = ih > iw + 16;
				if (
					(wide && root.classList.contains('msk-projects-phone-portrait')) ||
					(tall && root.classList.contains('msk-projects-phone-landscape'))
				) {
					try {
						mskProjectsPhoneOrientHidePending();
					} catch (_) {}
					try {
						mskProjectsScheduleOrientationRelayout();
					} catch (_) {}
				}
			} catch (_) {}
			try {
				if (mskProjectsMindmapRefreshDebounce) clearTimeout(mskProjectsMindmapRefreshDebounce);
			} catch {}
			mskProjectsMindmapRefreshDebounce = setTimeout(() => {
				mskProjectsMindmapRefreshDebounce = null;
				if (!mskProjectsMindmapLayoutResizeMeaningful(false)) return;
				runProjectsMindmapLayoutTick();
			}, 150);
		}
		try {
			const _lv0 = mskProjectsLayoutViewportBox();
			mskProjectsMindmapLastLayoutIw = _lv0.w;
			mskProjectsMindmapLastLayoutIh = _lv0.h;
		} catch {}
		try {
			window.__mskProjectsRelayout = runProjectsMindmapLayoutTick;
			try {
				window.mskProjectsIpadLsReadyToReveal = mskProjectsIpadLsReadyToReveal;
			} catch (_) {}
			window.__mskProjectsRepaintPortraitGraphics = function (force) {
				try {
					runProjectsMindmapLayoutTick(!!force);
				} catch (_) {}
			};
		} catch (_) {}

		if (!document.documentElement.dataset.mskProjectsMindmapRelisten) {
			document.documentElement.dataset.mskProjectsMindmapRelisten = '1';
			window.addEventListener('msk-relayout-projects-mindmap', () => {
				try {
					mskProjectsMindmapLastLayoutIw = -1;
					mskProjectsMindmapLastLayoutIh = -1;
				} catch {}
				try {
					mskApplyProjectsIpadLandscapeDocumentMode();
					runProjectsMindmapLayoutTick(true);
				} catch {}
			});
		}

		window.addEventListener('resize', refreshProjectsMindmapLayout);
		/* Chrome: flere resize-ticks efter rotation — ekstra pass når mål er stabile */
		window.addEventListener('orientationchange', () => {
			try {
				mskProjectsMindmapLastLayoutIw = -1;
				mskProjectsMindmapLastLayoutIh = -1;
			} catch {}
			try {
				if (mskProjectsMindmapRefreshDebounce) clearTimeout(mskProjectsMindmapRefreshDebounce);
			} catch {}
			mskProjectsScheduleOrientationRelayout();
		});
		/* Fuld layout: window.resize + orientationchange (ingen visualViewport-overlay — undgår hoppende streger). */

		// Mark as initialized to avoid duplicate event listeners on re-run.
		brain.dataset.animInit = '1';
		try {
			mskBindProjectsMindmapLinkBlurAfterTap();
		} catch (_) {}
		if (isPreview) {
			try {
				const container = document.querySelector('.brainstorm-container');
				if (container) {
					container.classList.add('preview-ready');
					container.dataset.mskRevealed = '1';
					document.documentElement.classList.remove('msk-mindmap-booting');
					document.documentElement.classList.add('msk-projects-mindmap-painted');
					document.documentElement.dataset.mskMindmapRevealed = '1';
				}
			} catch {}
		}
	}

	// Initialize brain animations (eksponeret til failsafe i projects.html)
	try {
		window.__mskProjectsMindmapInitFn = initBrainAnimations;
	} catch (_) {}
	initBrainAnimations();

	// Re-run init when navigating to the projects section (e.g. clicking "projekter")
	window.addEventListener('hashchange', () => setTimeout(initBrainAnimations, 50));
	document.addEventListener('click', (e) => {
		const a = e.target && e.target.closest ? e.target.closest('a') : null;
		const href = a ? (a.getAttribute('href') || '') : '';
		if (href.toLowerCase().includes('projekter') || href.toLowerCase().includes('#projekter')) {
			setTimeout(initBrainAnimations, 50);
		}
	});
}
if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', mskMainDomBoot);
} else {
	mskMainDomBoot();
}
})();

/* Samme video-play design hvis DOM allerede er klar (script sidst i body), ved tilbage fra bfcache, m.m. */
try {
	if (document.readyState !== 'loading') {
		mskInitNativeVideoPlayOverlays();
	}
} catch {}
try {
	window.addEventListener('pageshow', function (ev) {
		try {
			if (ev.persisted) mskInitNativeVideoPlayOverlays();
		} catch {}
	});
} catch {}

// Ensure lazy video init runs after DOM is ready
window.addEventListener('load', function () {
	const lazyContainers = document.querySelectorAll('.video-lazy');
	lazyContainers.forEach((container) => {
		if (container.getAttribute('data-bound') === 'true') return;
		container.setAttribute('data-bound', 'true');
		container.addEventListener('click', function () {
			const videoId = container.getAttribute('data-video-id');
			if (!videoId) return;
			const iframe = document.createElement('iframe');
			iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`;
			iframe.title = 'Twister Video';
			iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
			iframe.allowFullscreen = true;
			iframe.referrerPolicy = 'strict-origin-when-cross-origin';
			iframe.style.position = 'absolute';
			iframe.style.inset = '0';
			iframe.style.width = '100%';
			iframe.style.height = '100%';
			iframe.style.border = '0';
			container.innerHTML = '';
			container.appendChild(iframe);
		});
	});
}); 

/**
 * Projektsider: klik på billeder åbner central lightbox; video med dobbeltklik (enkeltklik = afspil inline).
 * Afvis med data-no-lightbox på elementet eller forælder .msk-no-asset-lightbox.
 */
(function initMskProjectAssetLightbox() {
	const LB_ID = 'msk-asset-lightbox';
	let lastFocus = null;

	function isLightboxPage() {
		try {
			if (window.self !== window.top) return false;
			if (document.documentElement.classList.contains('transition-preview')) return false;
			const b = document.body;
			if (!b || !b.classList) return false;
			const deny = new Set([
				'projects-page',
				'home-notebook-page',
				'about-sketchbook-page',
				'contact-sketchbook-page',
			]);
			return [...b.classList].some((c) => c.endsWith('-page') && !deny.has(c));
		} catch {
			return false;
		}
	}

	function hasNoLightbox(el) {
		let n = el;
		for (let i = 0; i < 12 && n; i++) {
			if (n.getAttribute && n.getAttribute('data-no-lightbox') !== null) return true;
			if (n.classList && n.classList.contains('msk-no-asset-lightbox')) return true;
			n = n.parentElement;
		}
		return false;
	}

	function shouldExcludeImg(el) {
		if (!el || String(el.tagName).toLowerCase() !== 'img') return true;
		if (hasNoLightbox(el)) return true;
		if (el.closest && el.closest('.navbar')) return true;
		if (el.closest && el.closest(`#${LB_ID}`)) return true;
		const alt = (el.getAttribute('alt') || '').toLowerCase();
		if (/\blogo\b/i.test(alt)) return true;
		const cls = String(el.className || '').toLowerCase();
		if (cls.includes('logo') && !cls.includes('poster') && !cls.includes('headline')) return true;
		return false;
	}

	function shouldExcludeVideo(el) {
		if (!el || String(el.tagName).toLowerCase() !== 'video') return true;
		if (hasNoLightbox(el)) return true;
		if (el.closest && el.closest('.navbar')) return true;
		if (el.closest && el.closest(`#${LB_ID}`)) return true;
		return false;
	}

	/**
	 * Samme kant-sanitering som --vh/--vw på projektsider (layout + inner), samme tal som du ser i DevTools.
	 * Bruges til lightbox: layout-kanter + orienterings-korrektur (RDM/WebKit).
	 */
	function mskAssetLightboxViewportSidesPx() {
		const lb = mskProjectsLayoutViewportBox();
		let rw = lb.w;
		let rh = lb.h;
		const iw = Math.round(Math.max(1, window.innerWidth || 0));
		const ih = Math.round(Math.max(1, window.innerHeight || 0));
		if (ih >= 200) rh = Math.round(Math.max(rh, ih, lb.h));
		if (iw >= 200) rw = Math.round(Math.max(rw, iw, lb.w));
		if (rh < 80 && lb.h >= 80) rh = lb.h;
		if (rw < 80 && lb.w >= 80) rw = lb.w;

		/*
		 * RDM / WebKit kan bytte clientWidth ↔ clientHeight ift. orientation.
		 * Brug CSS orientation + fallback så “bred” altid er layout-bredde og “høj” layout-højde.
		 */
		let portrait;
		try {
			portrait = window.matchMedia ? window.matchMedia('(orientation: portrait)').matches : null;
		} catch {
			portrait = null;
		}
		if (portrait == null) {
			try {
				const ot = screen.orientation && screen.orientation.type;
				if (ot && String(ot).includes('portrait')) portrait = true;
				else if (ot && String(ot).includes('landscape')) portrait = false;
			} catch {
				portrait = null;
			}
		}
		if (portrait == null) {
			portrait = rh >= rw;
		}
		if (portrait && rw > rh) {
			const tmp = rw;
			rw = rh;
			rh = tmp;
		} else if (!portrait && rh > rw) {
			const tmp = rw;
			rw = rh;
			rh = tmp;
		}
		return { rw, rh };
	}

	function applyMskAssetLightboxBox(root) {
		if (!root) return;
		let rw;
		let rh;
		const dRw = root.dataset.mskLbRw;
		const dRh = root.dataset.mskLbRh;
		if (dRw != null && dRw !== '' && dRh != null && dRh !== '') {
			rw = parseFloat(dRw, 10);
			rh = parseFloat(dRh, 10);
		}
		if (!(Number.isFinite(rw) && rw > 0 && Number.isFinite(rh) && rh > 0)) {
			const b = mskAssetLightboxViewportSidesPx();
			rw = b.rw;
			rh = b.rh;
			try {
				root.dataset.mskLbRw = String(rw);
				root.dataset.mskLbRh = String(rh);
			} catch {}
		}
		/*
		 * Max-ramme i viewport. Når medie-dimensioner kendes: tilpas frame til
		 * aspect ratio (hele enheden synlig — ikke crop via object-fit:cover).
		 */
		const padReserve = 72;
		const frame = root.querySelector('.msk-asset-lightbox__frame');
		const stage = root.querySelector('.msk-asset-lightbox__stage');
		if (!frame || !stage) return;
		const maxW = Math.min(0.96 * rw, 1100);
		const maxH = Math.min(0.86 * rh, 920, Math.max(160, rh - padReserve));
		let frameW = maxW;
		let stageH = Math.min(0.78 * rh, 900, Math.max(160, rh - padReserve));
		try {
			const media = stage.querySelector('.msk-asset-lightbox__img, .msk-asset-lightbox__video');
			if (media) {
				let nw = 0;
				let nh = 0;
				if (media.tagName === 'IMG') {
					nw = media.naturalWidth || 0;
					nh = media.naturalHeight || 0;
				} else if (media.tagName === 'VIDEO') {
					nw = media.videoWidth || 0;
					nh = media.videoHeight || 0;
				}
				if (nw > 0 && nh > 0) {
					const scale = Math.min(maxW / nw, maxH / nh);
					frameW = Math.max(140, nw * scale);
					stageH = Math.max(140, nh * scale);
				}
			}
		} catch (_) {}
		const fw = `${Math.round(frameW)}px`;
		const sh = `${Math.round(stageH)}px`;
		/* important: slår eventuel side-specifik !important/overskrivning i RDM */
		frame.style.setProperty('width', fw, 'important');
		frame.style.setProperty('min-width', fw, 'important');
		frame.style.setProperty('max-width', fw, 'important');
		stage.style.setProperty('width', fw, 'important');
		stage.style.setProperty('min-width', fw, 'important');
		stage.style.setProperty('max-width', fw, 'important');
		stage.style.setProperty('min-height', sh, 'important');
		stage.style.setProperty('height', sh, 'important');
		stage.style.setProperty('max-height', sh, 'important');
	}

	function clearMskAssetLightboxBox(root) {
		if (!root) return;
		const frame = root.querySelector('.msk-asset-lightbox__frame');
		const stage = root.querySelector('.msk-asset-lightbox__stage');
		if (frame) {
			frame.style.removeProperty('width');
			frame.style.removeProperty('min-width');
			frame.style.removeProperty('max-width');
		}
		if (stage) {
			try {
				stage.style.removeProperty('width');
				stage.style.removeProperty('min-width');
				stage.style.removeProperty('max-width');
			} catch {}
			stage.style.removeProperty('min-height');
			stage.style.removeProperty('height');
			stage.style.removeProperty('max-height');
		}
		try {
			delete root.dataset.mskLbRw;
			delete root.dataset.mskLbRh;
			delete root.dataset.mskLbVmin;
		} catch {}
	}

	function ensureShell() {
		let root = document.getElementById(LB_ID);
		if (root) return root;
		root = document.createElement('div');
		root.id = LB_ID;
		root.className = 'msk-asset-lightbox';
		root.setAttribute('role', 'dialog');
		root.setAttribute('aria-modal', 'true');
		root.setAttribute('aria-hidden', 'true');
		root.innerHTML = [
			'<div class="msk-asset-lightbox__backdrop" data-msk-lb-dismiss="1"></div>',
			'<button type="button" class="msk-asset-lightbox__close" aria-label="Luk"></button>',
			'<div class="msk-asset-lightbox__frame">',
			'<div class="msk-asset-lightbox__stage"></div>',
			'</div>',
		].join('');
		document.body.appendChild(root);
		root.querySelector('.msk-asset-lightbox__backdrop').addEventListener('click', close);
		root.querySelector('.msk-asset-lightbox__close').addEventListener('click', (e) => {
			try {
				e.preventDefault();
			} catch {}
			close();
		});
		return root;
	}

	function buildVideoFrom(sourceEl) {
		const v = document.createElement('video');
		v.setAttribute('controls', '');
		v.setAttribute('playsinline', '');
		v.className = 'msk-asset-lightbox__video';
		const poster = sourceEl.getAttribute('poster');
		if (poster) v.setAttribute('poster', poster);
		let got = false;
		try {
			sourceEl.querySelectorAll('source').forEach((s) => {
				const u = s.getAttribute('src') || s.src;
				if (!u) return;
				const ns = document.createElement('source');
				ns.src = u;
				if (s.getAttribute('type')) ns.setAttribute('type', s.getAttribute('type'));
				v.appendChild(ns);
				got = true;
			});
		} catch {}
		if (!got && sourceEl.currentSrc) {
			v.src = sourceEl.currentSrc;
		} else if (!got && sourceEl.src) {
			v.src = sourceEl.src;
		}
		try {
			v.load();
		} catch {}
		return v;
	}

	function openFromImg(el) {
		const root = ensureShell();
		try {
			delete root.dataset.mskLbRw;
			delete root.dataset.mskLbRh;
			delete root.dataset.mskLbVmin;
		} catch {}
		const stage = root.querySelector('.msk-asset-lightbox__stage');
		stage.innerHTML = '';
		const fullSrc = el.getAttribute('data-lightbox-src') || el.currentSrc || el.getAttribute('src');
		const img = document.createElement('img');
		img.src = fullSrc;
		img.alt = el.getAttribute('alt') || '';
		img.className = 'msk-asset-lightbox__img';
		img.decoding = 'async';
		img.loading = 'eager';
		stage.appendChild(img);
		img.addEventListener(
			'load',
			() => {
				try {
					applyMskAssetLightboxBox(root);
				} catch {}
			},
			{ once: true },
		);
		try {
			if (img.decode) {
				img.decode().then(
					() => {
						try {
							applyMskAssetLightboxBox(root);
						} catch {}
					},
					() => {},
				);
			}
		} catch {}
		root.setAttribute('aria-hidden', 'false');
		root.classList.add('is-open');
		document.body.classList.add('msk-asset-lightbox-open');
		lastFocus = document.activeElement;
		/* Fokus på dialog-roden — ikke på luk-knappen (undgår at knappen skifter udseende 1. vs 2. åbning pga. :focus) */
		try {
			if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
			root.focus({ preventScroll: true });
		} catch {}
		applyMskAssetLightboxBox(root);
		try {
			requestAnimationFrame(() => applyMskAssetLightboxBox(root));
		} catch {}
	}

	function openFromVideo(sourceEl) {
		try {
			sourceEl.pause();
		} catch {}
		const root = ensureShell();
		try {
			delete root.dataset.mskLbRw;
			delete root.dataset.mskLbRh;
			delete root.dataset.mskLbVmin;
		} catch {}
		const stage = root.querySelector('.msk-asset-lightbox__stage');
		stage.innerHTML = '';
		const vid = buildVideoFrom(sourceEl);
		stage.appendChild(vid);
		vid.addEventListener(
			'loadedmetadata',
			() => {
				try {
					applyMskAssetLightboxBox(root);
				} catch {}
			},
			{ once: true },
		);
		try {
			mskInitNativeVideoPlayOverlays();
		} catch {}
		root.setAttribute('aria-hidden', 'false');
		root.classList.add('is-open');
		document.body.classList.add('msk-asset-lightbox-open');
		lastFocus = document.activeElement;
		try {
			if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
			root.focus({ preventScroll: true });
		} catch {}
		applyMskAssetLightboxBox(root);
		try {
			requestAnimationFrame(() => applyMskAssetLightboxBox(root));
		} catch {}
	}

	function close() {
		const root = document.getElementById(LB_ID);
		if (!root || !root.classList.contains('is-open')) return;
		clearMskAssetLightboxBox(root);
		const v = root.querySelector('.msk-asset-lightbox__video');
		if (v) {
			try {
				v.pause();
			} catch {}
		}
		const stage = root.querySelector('.msk-asset-lightbox__stage');
		if (stage) stage.innerHTML = '';
		root.classList.remove('is-open');
		root.setAttribute('aria-hidden', 'true');
		document.body.classList.remove('msk-asset-lightbox-open');
		try {
			root.blur();
		} catch {}
		if (lastFocus && typeof lastFocus.focus === 'function') {
			try {
				lastFocus.focus();
			} catch {}
		}
		lastFocus = null;
	}

	function isDesktopPointerLightbox() {
		try {
			return window.matchMedia && window.matchMedia('(hover: hover)').matches;
		} catch {
			return true;
		}
	}

	document.addEventListener(
		'click',
		(e) => {
			if (!isLightboxPage()) return;
			const t = e.target;
			if (!t || !t.tagName) return;
			const tag = String(t.tagName).toLowerCase();

			if (tag === 'img') {
				if (shouldExcludeImg(t)) return;
				try {
					e.preventDefault();
					e.stopPropagation();
				} catch {}
				openFromImg(t);
				return;
			}

			/* Computer / mus: ét klik åbner video i lightbox. Touch: enkeltklik = afspilning; brug dobbeltklik. */
			if (tag === 'video') {
				if (!isDesktopPointerLightbox()) return;
				if (shouldExcludeVideo(t)) return;
				try {
					e.preventDefault();
					e.stopPropagation();
				} catch {}
				openFromVideo(t);
			}
		},
		true
	);

	document.addEventListener(
		'dblclick',
		(e) => {
			if (!isLightboxPage()) return;
			if (isDesktopPointerLightbox()) return;
			const t = e.target;
			if (!t || String(t.tagName).toLowerCase() !== 'video') return;
			if (shouldExcludeVideo(t)) return;
			try {
				e.preventDefault();
				e.stopPropagation();
			} catch {}
			openFromVideo(t);
		},
		true
	);

	document.addEventListener('keydown', (e) => {
		if (e.key !== 'Escape') return;
		const root = document.getElementById(LB_ID);
		if (!root || !root.classList.contains('is-open')) return;
		try {
			e.preventDefault();
		} catch {}
		close();
	});

	function onMskAssetLightboxViewportChange() {
		try {
			const root = document.getElementById(LB_ID);
			if (root && root.classList.contains('is-open')) {
				try {
					delete root.dataset.mskLbRw;
					delete root.dataset.mskLbRh;
					delete root.dataset.mskLbVmin;
				} catch {}
				applyMskAssetLightboxBox(root);
			}
		} catch {}
	}
	window.addEventListener('resize', onMskAssetLightboxViewportChange, { passive: true });
	window.addEventListener('orientationchange', onMskAssetLightboxViewportChange, { passive: true });
	try {
		if (window.visualViewport) {
			window.visualViewport.addEventListener('resize', onMskAssetLightboxViewportChange, { passive: true });
		}
	} catch {}

	function refreshLightboxRootClass() {
		try {
			document.documentElement.classList.toggle('msk-asset-lightbox-active', isLightboxPage());
			/* Synk cursor med shouldExcludeImg — ellers får logoer zoom-in selvom klik er afvist */
			if (isLightboxPage()) {
				document
					.querySelectorAll(
						'.page-content img, .unge-mod-uv-content img, .brainfarts-content img, main img'
					)
					.forEach((img) => {
						try {
							if (shouldExcludeImg(img) && !img.hasAttribute('data-no-lightbox')) {
								img.setAttribute('data-no-lightbox', '');
							}
						} catch {}
					});
			}
		} catch {}
	}
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', refreshLightboxRootClass);
	} else {
		refreshLightboxRootClass();
	}
})();

// Global corner page-turn handles (fallback only).
// Must run AFTER DOMContentLoaded so page-specific flip handles (Om mig/Kontakt/Projekter)
// already exist — otherwise duplicates sit under/over and steal the peel gesture.
(function initGlobalCornerPageTurnHandles() {
	function boot() {
		try {
			// Never add handles inside iframes (preview/measure/reveal overlays).
			if (window.self !== window.top) return;
		} catch {
			return;
		}

		try {
			const qs = (window.location.search || '').toLowerCase();
			if (qs.includes('preview=1') || qs.includes('measure=1') || qs.includes('reveal=1')) return;
		} catch {}

		// If a page already injected its own handles (interactive), don't add duplicates.
		if (document.querySelector('.page-turn-handle--left') || document.querySelector('.page-turn-handle--right')) return;

		const DRAG_PX = Math.max(220, Math.min(520, Math.round((mskViewportSize().w || window.innerWidth) * 0.32)));
		const THRESH = Math.round(DRAG_PX * 0.5); // only commit after passing the middle

		function normalizeFileName() {
			let p = '';
			try { p = (window.location.pathname || ''); } catch {}
			p = (p.split('?')[0] || '').toLowerCase();
			const parts = p.split('/').filter(Boolean);
			const last = parts.length ? parts[parts.length - 1] : '';
			return last || 'index.html';
		}

		// Linear reading order (no wrap-around):
		// Projekter is the start page, Kontakt is the end page.
		const order = ['projects.html', 'about.html', 'contact.html'];
		const cur = normalizeFileName();
		const idx = order.indexOf(cur);
		const prev = (idx > 0) ? order[idx - 1] : null;
		const next = (idx >= 0 && idx < order.length - 1) ? order[idx + 1] : null;

		function ensureHandle(side) {
			const el = document.createElement('div');
			el.className = `page-turn-handle page-turn-handle--${side}`;
			el.setAttribute('aria-hidden', 'true');
			el.dataset.target = (side === 'left') ? prev : next;
			document.body.appendChild(el);
			return el;
		}

		function triggerNav(targetFile) {
			if (!targetFile) return;
			try {
				const a = document.querySelector(`a[href="${CSS.escape(targetFile)}"]`);
				if (a) { a.click(); return; } // lets existing flip handlers run
			} catch {}
			try { window.location.href = targetFile; } catch {}
		}

		const left = prev ? ensureHandle('left') : null;
		const right = next ? ensureHandle('right') : null;
		try { mskSizePaperHandles(); } catch {}

		// Bottom-left: pull to the RIGHT to go to prev.
		if (left) left.addEventListener('pointerdown', (e) => {
			if (!e || e.button !== 0) return;
			if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			const startX = e.clientX;
			const onUp = (ev) => {
				window.removeEventListener('pointerup', onUp, true);
				window.removeEventListener('pointercancel', onUp, true);
				const dx = (ev && typeof ev.clientX === 'number') ? (ev.clientX - startX) : 0;
				if (dx >= THRESH) triggerNav(left.dataset.target);
			};
			window.addEventListener('pointerup', onUp, true);
			window.addEventListener('pointercancel', onUp, true);
		}, { passive: false });

		// Bottom-right: pull to the LEFT to go to next.
		if (right) right.addEventListener('pointerdown', (e) => {
			if (!e || e.button !== 0) return;
			if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			const startX = e.clientX;
			const onUp = (ev) => {
				window.removeEventListener('pointerup', onUp, true);
				window.removeEventListener('pointercancel', onUp, true);
				const dx = (ev && typeof ev.clientX === 'number') ? (startX - ev.clientX) : 0;
				if (dx >= THRESH) triggerNav(right.dataset.target);
			};
			window.addEventListener('pointerup', onUp, true);
			window.addEventListener('pointercancel', onUp, true);
		}, { passive: false });
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', boot, { once: true });
	} else {
		// Page-specific inits also listen for DOMContentLoaded — run after them.
		window.setTimeout(boot, 0);
	}
})();

/** Kontakt + iPad/tablet landskab/portræt: lås dokument-scroll (touch/wheel) og fjern ødelagt inline --vh. */
(function mskContactIpadLandscapeNoScroll() {
	function isContactPage() {
		return (
			document.body &&
			document.body.classList &&
			document.body.classList.contains('contact-sketchbook-page')
		);
	}
	function isLandscapeLock() {
		try {
			if (!window.matchMedia) return false;
			if (!window.matchMedia('(min-width: 1024px) and (max-width: 1366px)').matches) return false;
			return (
				window.matchMedia('(orientation: landscape)').matches ||
				window.matchMedia('(min-aspect-ratio: 1/1)').matches
			);
		} catch {
			return false;
		}
	}
	function isPortraitLock() {
		try {
			if (!window.matchMedia) return false;
			if (!window.matchMedia('(min-width: 641px) and (max-width: 1366px)').matches) return false;
			if (!window.matchMedia('(orientation: portrait)').matches) return false;
			return !isLandscapeLock();
		} catch {
			return false;
		}
	}
	function isLockViewport() {
		return isLandscapeLock() || isPortraitLock();
	}
	function applyLock() {
		if (!isContactPage()) return;
		const landscapeOn = isLandscapeLock();
		const portraitOn = isPortraitLock();
		const on = landscapeOn || portraitOn;
		const root = document.documentElement;
		const body = document.body;
		root.classList.toggle('msk-contact-ipad-landscape-no-scroll', landscapeOn);
		root.classList.toggle('msk-contact-ipad-portrait-no-scroll', portraitOn);
		if (on) {
			root.style.removeProperty('--vh');
			root.style.removeProperty('--vw');
			root.style.overflow = 'hidden';
			root.style.height = '100%';
			root.style.maxHeight = '100%';
			root.style.position = 'fixed';
			root.style.width = '100%';
			root.style.inset = '0';
			body.style.overflow = 'hidden';
			body.style.height = '100%';
			body.style.maxHeight = '100%';
			body.style.position = 'fixed';
			body.style.width = '100%';
			body.style.inset = '0';
		} else {
			['overflow', 'height', 'maxHeight', 'position', 'width', 'inset'].forEach((prop) => {
				root.style[prop] = '';
				body.style[prop] = '';
			});
		}
	}
	function blockScroll(e) {
		/* Aldrig blokér scroll på projektsider (case studies) */
		try {
			const b = document.body;
			if (
				b &&
				b.classList &&
				(b.classList.contains('repop-page') ||
					b.classList.contains('durex-page') ||
					b.classList.contains('naturlig-page') ||
					b.classList.contains('kobajer-page') ||
					b.classList.contains('twister-page') ||
					b.classList.contains('byens-landhandel-page') ||
					b.classList.contains('brainfarts-page') ||
					b.classList.contains('unge-mod-uv-page'))
			) {
				return;
			}
		} catch (_) {}
		if (!isContactPage() || !isLockViewport()) return;
		if (mskAllowBrowserZoomGesture(e)) return;
		if (mskIsBrowserPageZoomed()) return;
		e.preventDefault();
	}
	applyLock();
	window.addEventListener('resize', applyLock);
	window.addEventListener('orientationchange', function () {
		window.setTimeout(applyLock, 50);
	});
	document.addEventListener('DOMContentLoaded', applyLock);
	window.addEventListener(
		'touchmove',
		blockScroll,
		{ passive: false, capture: true }
	);
	window.addEventListener('wheel', blockScroll, { passive: false, capture: true });
})();

/** Projekter + iPad/tablet landskab: lås dokument-scroll (som kontakt). */
(function mskProjectsIpadLandscapeNoScroll() {
	function isProjectsPage() {
		return (
			document.body &&
			document.body.classList &&
			document.body.classList.contains('projects-page') &&
			document.body.classList.contains('sketchbook-theme')
		);
	}
	function isLandscapeLock() {
		try {
			if (!window.matchMedia) return false;
			if (!window.matchMedia('(min-width: 1024px) and (max-width: 1366px)').matches) return false;
			return (
				window.matchMedia('(orientation: landscape)').matches ||
				window.matchMedia('(min-aspect-ratio: 1/1)').matches
			);
		} catch {
			return false;
		}
	}
	function scheduleMindmapRelayoutAfterLock() {
		try {
			if (typeof window.mskProjectsMindmapRelayoutAfterTabletOrientation === 'function') {
				window.mskProjectsMindmapRelayoutAfterTabletOrientation(true);
			} else if (typeof window.__mskProjectsRelayout === 'function') {
				window.__mskProjectsRelayout(true);
			}
		} catch (_) {}
	}
	function applyLock() {
		if (!isProjectsPage()) return;
		const wasOn = document.documentElement.classList.contains('msk-projects-ipad-landscape');
		const wasPortrait = document.documentElement.classList.contains('msk-projects-ipad-portrait');
		const on = mskApplyProjectsIpadLandscapeDocumentMode();
		const portraitOn = document.documentElement.classList.contains('msk-projects-ipad-portrait');
		if (on || portraitOn) {
			document.documentElement.style.removeProperty('--vh');
			document.documentElement.style.removeProperty('--vw');
			if ((on && !wasOn) || (portraitOn && !wasPortrait)) scheduleMindmapRelayoutAfterLock();
		}
	}
	function blockScroll(e) {
		if (!isProjectsPage()) return;
		try {
			/* Kun blokér når dokumentet faktisk er låst — undgå at wheel-capture spilder over på projektsider */
			const html = document.documentElement;
			const locked =
				html.classList.contains('msk-projects-ipad-landscape-no-scroll') ||
				html.classList.contains('msk-projects-ipad-portrait-no-scroll') ||
				html.classList.contains('msk-projects-phone-portrait-no-scroll') ||
				html.classList.contains('msk-projects-ipad-landscape') ||
				html.classList.contains('msk-projects-ipad-portrait') ||
				html.classList.contains('msk-projects-phone-portrait');
			if (!locked) return;
			if (
				mskIsProjectsTabletLandscapeViewport() ||
				mskIsProjectsTabletPortraitViewport() ||
				mskIsProjectsPhonePortraitViewport()
			) {
				if (mskAllowBrowserZoomGesture(e)) return;
				if (mskIsBrowserPageZoomed()) return;
				e.preventDefault();
			}
		} catch (_) {}
	}
	function applyLockAfterReady() {
		applyLock();
	}
	window.addEventListener('resize', applyLock);
	window.addEventListener('orientationchange', function () {
		window.setTimeout(function () {
			applyLock();
			try {
				if (typeof window.mskProjectsScheduleOrientationRelayout === 'function') {
					window.mskProjectsScheduleOrientationRelayout();
				}
			} catch (_) {}
		}, 50);
	});
	document.addEventListener('DOMContentLoaded', () => {
		window.setTimeout(applyLockAfterReady, 0);
	});
	window.addEventListener(
		'touchmove',
		blockScroll,
		{ passive: false, capture: true }
	);
	window.addEventListener('wheel', blockScroll, { passive: false, capture: true });
})();

/** Når siden er zoomet: tillad pan/scroll (html-klasse til CSS). */
(function mskBrowserZoomPanMode() {
	function sync() {
		mskSyncBrowserZoomPanMode();
	}
	sync();
	if (window.visualViewport) {
		window.visualViewport.addEventListener('resize', sync, { passive: true });
		window.visualViewport.addEventListener('scroll', sync, { passive: true });
	}
	window.addEventListener('resize', sync, { passive: true });
	window.addEventListener('orientationchange', () => window.setTimeout(sync, 50), { passive: true });
	document.addEventListener('DOMContentLoaded', sync);
})();

/**
 * Desktop: projektsider (case studies) — ryd hængende overflow/position-låse fra mindmap/transitions.
 * Telefon/tablet røres ikke.
 */
(function mskDesktopProjectCaseStudyAllowScroll() {
	const CASE_STUDY = [
		'repop-page',
		'naturlig-page',
		'durex-page',
		'kobajer-page',
		'twister-page',
		'byens-landhandel-page',
		'brainfarts-page',
		'unge-mod-uv-page'
	];
	function isDesktop() {
		try {
			if (!window.matchMedia) return (window.innerWidth || 0) >= 1025;
			return (
				window.matchMedia('(min-width: 1025px)').matches ||
				(window.matchMedia('(min-width: 1024px)').matches &&
					window.matchMedia('(hover: hover)').matches &&
					window.matchMedia('(pointer: fine)').matches)
			);
		} catch (_) {
			return (window.innerWidth || 0) >= 1025;
		}
	}
	function isCaseStudyPage() {
		try {
			const b = document.body;
			if (!b || !b.classList) return false;
			if (b.classList.contains('projects-page')) return false;
			return CASE_STUDY.some((c) => b.classList.contains(c));
		} catch (_) {
			return false;
		}
	}
	function unlock() {
		try {
			if (!isCaseStudyPage() || !isDesktop()) return;
			const html = document.documentElement;
			const body = document.body;
			/* Safari: kun html scroller; body overflow:visible (begge akser) */
			html.style.setProperty('overflow-x', 'hidden', 'important');
			html.style.setProperty('overflow-y', 'scroll', 'important');
			html.style.setProperty('overscroll-behavior-y', 'auto', 'important');
			html.style.setProperty('height', 'auto', 'important');
			html.style.setProperty('max-height', 'none', 'important');
			html.style.setProperty('position', 'static', 'important');
			html.style.removeProperty('inset');
			html.style.removeProperty('width');
			/* Én shorthand — undgå mixed overflow-x/y der gør overflow-y til auto */
			body.style.setProperty('overflow', 'visible', 'important');
			body.style.setProperty('overscroll-behavior-y', 'auto', 'important');
			body.style.setProperty('height', 'auto', 'important');
			body.style.setProperty('max-height', 'none', 'important');
			body.style.setProperty('position', 'relative', 'important');
			body.style.removeProperty('inset');
			body.style.removeProperty('width');
			html.classList.remove(
				'msk-projects-ipad-landscape-no-scroll',
				'msk-projects-ipad-portrait-no-scroll',
				'msk-projects-phone-portrait-no-scroll',
				'msk-projects-ipad-landscape',
				'msk-projects-ipad-portrait',
				'msk-projects-phone-portrait',
				'msk-mindmap-booting'
			);
			body.classList.remove('ai-close-active');
		} catch (_) {}
	}
	unlock();
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', unlock);
	}
	window.addEventListener('pageshow', unlock);
	window.addEventListener('load', unlock);
})();

/* Fjernet mskProjectsIpadLandscapeMindmapBoot + mskProjectsMindmapGuaranteedRunner — gav blink ved refresh. */

(function mskBuildStamp() {
	function place() {
		try {
			if (window.self !== window.top) return;
			const params = new URLSearchParams(window.location.search || '');
			if (params.has('preview')) return;
			if (document.documentElement.classList.contains('transition-preview')) return;
		} catch { return; }
			const stampText = 'update torsdag 10 dec - klokken 07:40';
		let el = document.querySelector('.msk-build-stamp');
		if (!el) {
			el = document.createElement('p');
			el.className = 'msk-build-stamp';
			(document.body || document.documentElement).appendChild(el);
		}
		el.textContent = stampText;
	}
	if (document.body) place();
	else document.addEventListener('DOMContentLoaded', place);
})();
