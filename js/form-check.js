/* Kontaktformular: freundliche Prüfung vor dem Absenden (WCAG 3.3.1 / 3.3.3).
   Fehlertext steht unter dem Feld, ist per aria-describedby verknüpft, das erste
   fehlerhafte Feld bekommt den Fokus. Ohne JS greift die Prüfung des Servers. */
(() => {
  const form = document.querySelector("#kontakt form");
  if (!form) return;
  const MSG = {
    name: "Bitte geben Sie Ihren Namen an.",
    email: "Bitte geben Sie eine gültige E-Mail-Adresse an, z. B. name@beispiel.de.",
    nachricht: "Bitte schreiben Sie kurz, worum es geht."
  };
  const fields = [...form.querySelectorAll("[required]")];

  const setError = (f, text) => {
    const id = f.id + "-error";
    let err = document.getElementById(id);
    const ids = (f.getAttribute("aria-describedby") || "").split(" ").filter((x) => x && x !== id);
    if (text) {
      if (!err) {
        err = document.createElement("span");
        err.className = "field__error"; err.id = id;
        f.closest(".field").appendChild(err);
      }
      err.textContent = text;
      f.setAttribute("aria-invalid", "true");
      f.setAttribute("aria-describedby", [...ids, id].join(" "));
    } else {
      err?.remove();
      f.removeAttribute("aria-invalid");
      ids.length ? f.setAttribute("aria-describedby", ids.join(" ")) : f.removeAttribute("aria-describedby");
    }
  };
  const check = (f) => {
    const v = f.value.trim();
    const bad = !v || (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v));
    setError(f, bad ? MSG[f.name] : "");
    return !bad;
  };

  form.addEventListener("submit", (e) => {
    const bad = fields.filter((f) => !check(f));
    if (bad.length) { e.preventDefault(); bad[0].focus(); }
  });
  /* Nach dem ersten Fehler beim Tippen sofort entwarnen */
  fields.forEach((f) => f.addEventListener("input", () => { if (f.getAttribute("aria-invalid")) check(f); }));
})();
