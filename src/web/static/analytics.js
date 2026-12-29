/* global document, window */
/*
 * Loads the GA4 tag only when the page names a measurement ID in a meta element
 * (the ID comes from the environment; see DOCS/RELEASE.md). The script is same-origin,
 * so the content security policy needs no inline script. Google's tag reads window.dataLayer.
 */
(function loadAnalytics() {
  const meta = document.querySelector('meta[name="ga4-measurement-id"]');
  if (meta === null) {
    return;
  }
  const id = meta.getAttribute("content");
  if (id === null || id === "") {
    return;
  }
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
  document.head.appendChild(script);
  window.dataLayer = window.dataLayer || [];
  const gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  gtag("js", new Date());
  gtag("config", id);
})();
