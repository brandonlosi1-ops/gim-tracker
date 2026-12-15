/* Loads the newest site version by itself. Each publish changes the ?v= number in index.html. */
(() => {
  const version = t => (t.match(/js\/app\.js\?v=(\w+)/) || [])[1], mine = version(document.documentElement.innerHTML);
  let last = 0;
  async function check() {
    if (document.hidden || Date.now() - last < 60000) return; last = Date.now();
    try {
      const now = version(await (await fetch("index.html", { cache: "no-cache" })).text());
      if (!now || now === mine || sessionStorage.getItem("gim-tried") === now) return;
      // never interrupt an open popup or half-typed text
      if (document.querySelector("dialog[open]") || [...document.querySelectorAll("textarea")].some(t => t.value) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { last = 0; return; }
      sessionStorage.setItem("gim-tried", now); location.reload();
    } catch (e) { /* offline or storage blocked: keep the current version */ }
  }
  check(); document.addEventListener("visibilitychange", check); setInterval(check, 120000);
})();
