// VCAJ Cricket - Google Analytics 4
// Measurement ID: G-0E3C7NKZ6Q
(function () {
  const measurementId = "G-0E3C7NKZ6Q";

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () {
    window.dataLayer.push(arguments);
  };

  // Prevent duplicate initialization on the same page
  if (window.__vcajGaInitialized) return;
  window.__vcajGaInitialized = true;

  window.gtag("js", new Date());
  window.gtag("config", measurementId);

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
  document.head.appendChild(script);
})();
