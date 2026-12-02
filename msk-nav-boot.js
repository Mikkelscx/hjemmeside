/*! msk-nav-boot: instant MENU before main script.js (~782KB) parses */
(function () {
	try {
		if (window.__mskNavBooted) return;
		window.__mskNavBooted = true;
		var html = document.documentElement;
		if (
			html.classList.contains('transition-preview') ||
			html.classList.contains('home-book-preview')
		) {
			return;
		}

		function withAssetV(href) {
			try {
				var v = window.mskAssetV;
				if (!v) return href;
				var u = new URL(href, location.href);
				if (u.origin !== location.origin) return href;
				if (u.searchParams.has('preview') || u.searchParams.has('book')) return href;
				if (u.searchParams.has('_t')) u.searchParams.delete('_t');
				if (u.searchParams.has('msknet')) u.searchParams.delete('msknet');
				if (!u.searchParams.has('v')) u.searchParams.set('v', v);
				return u.pathname.split('/').pop() + u.search + u.hash;
			} catch (e) {
				return href;
			}
		}

		function rewriteNavHrefs(menu) {
			try {
				var v = window.mskAssetV;
				if (!v || !menu) return;
				menu.querySelectorAll('a[href]').forEach(function (a) {
					var raw = (a.getAttribute('href') || '').trim();
					if (!raw || raw.charAt(0) === '#') return;
					if (/^https?:\/\//i.test(raw) && raw.indexOf(location.origin) !== 0) return;
					a.setAttribute('href', withAssetV(raw));
				});
			} catch (e) {}
		}

		function prefetchKeyRoutes() {
			try {
				var v = window.mskAssetV || '';
				var pages = ['index.html', 'projects.html', 'about.html', 'contact.html', 'ai-universe.html'];
				pages.forEach(function (p) {
					var href = v ? p + '?v=' + encodeURIComponent(v) : p;
					if (document.querySelector('link[data-msk-prefetch="' + href + '"]')) return;
					var link = document.createElement('link');
					link.rel = 'prefetch';
					link.href = href;
					link.setAttribute('data-msk-prefetch', href);
					document.head.appendChild(link);
				});
				if (v) {
					[
						'styles-' + v + '.css?v=' + encodeURIComponent(v),
						'script-' + v + '.js'
					].forEach(function (href) {
						if (document.querySelector('link[data-msk-prefetch="' + href + '"]')) return;
						var link = document.createElement('link');
						link.rel = 'prefetch';
						link.as = href.indexOf('.css') !== -1 ? 'style' : 'script';
						link.href = href;
						link.setAttribute('data-msk-prefetch', href);
						document.head.appendChild(link);
					});
				}
			} catch (e) {}
		}

		function boot() {
			var nav = document.querySelector('.navbar');
			if (!nav) return;
			var menu = nav.querySelector('.nav-menu');
			if (!menu) return;
			var container = nav.querySelector('.nav-container') || nav;

			rewriteNavHrefs(menu);

			var scrim = document.querySelector('.nav-scrim');
			if (!scrim) {
				scrim = document.createElement('div');
				scrim.className = 'nav-scrim';
				scrim.setAttribute('aria-hidden', 'true');
				(document.body || document.documentElement).appendChild(scrim);
			}

			var button = nav.querySelector('.nav-toggle');
			if (!button) {
				button = document.createElement('button');
				button.type = 'button';
				button.className = 'nav-toggle';
				button.setAttribute('aria-label', 'Åbn menu');
				button.setAttribute('aria-expanded', 'false');
				var menuId = (menu.getAttribute('id') || '').trim() || 'site-nav-menu';
				menu.setAttribute('id', menuId);
				button.setAttribute('aria-controls', menuId);
				var bars = document.createElement('span');
				bars.className = 'nav-toggle__bars';
				bars.appendChild(document.createElement('span'));
				var label = document.createElement('span');
				label.className = 'nav-toggle__label';
				label.textContent = 'Menu';
				button.appendChild(bars);
				button.appendChild(label);
				container.insertBefore(button, container.firstChild);
			}

			if (button.getAttribute('data-msk-nav-bound') === '1') return;
			button.setAttribute('data-msk-nav-bound', '1');

			function setOpen(nextOpen) {
				try {
					document.body.classList.toggle('nav-open', !!nextOpen);
				} catch (e) {}
				button.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
				button.setAttribute('aria-label', nextOpen ? 'Luk menu' : 'Åbn menu');
				if (nextOpen) {
					try {
						prefetchKeyRoutes();
					} catch (e2) {}
				}
			}

			window.__mskNavSetOpen = setOpen;
			window.__mskNavClose = function (instant) {
				setOpen(false);
				if (instant) {
					try {
						document.body.classList.add('nav-menu-hide-instant');
						window.setTimeout(function () {
							try {
								if (document.body.classList.contains('msk-phone-peel-nav-lock')) return;
								document.body.classList.remove('nav-menu-hide-instant');
							} catch (e) {}
						}, 80);
					} catch (e) {}
				}
			};

			button.addEventListener('click', function () {
				setOpen(!document.body.classList.contains('nav-open'));
			});
			scrim.addEventListener('click', function () {
				setOpen(false);
			});

			var gateMs = 0;
			menu.addEventListener('click', function (e) {
				try {
					var a = e.target && e.target.closest ? e.target.closest('a') : null;
					if (!a || !menu.contains(a)) return;
					var hrefAttr = (a.getAttribute('href') || '').trim();
					if (!hrefAttr || hrefAttr.charAt(0) === '#') return;
					if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
					setOpen(false);
					if (e.defaultPrevented) return;
					var now = Date.now();
					if (now - gateMs < 650) {
						e.preventDefault();
						return;
					}
					gateMs = now;
					var next = withAssetV(a.getAttribute('href') || a.href);
					e.preventDefault();
					try {
						e.stopPropagation();
					} catch (eStop) {}
					try {
						window.location.assign(next);
					} catch (eAssign) {
						window.location.href = next;
					}
				} catch (eClick) {}
			});

			window.addEventListener('keydown', function (e) {
				if (e.key === 'Escape') setOpen(false);
			});

			try {
				if ('requestIdleCallback' in window) {
					window.requestIdleCallback(prefetchKeyRoutes, { timeout: 1800 });
				} else {
					window.setTimeout(prefetchKeyRoutes, 900);
				}
			} catch (eIdle) {
				window.setTimeout(prefetchKeyRoutes, 900);
			}
		}

		if (document.body) boot();
		else document.addEventListener('DOMContentLoaded', boot, { once: true });
	} catch (e) {}
})();
