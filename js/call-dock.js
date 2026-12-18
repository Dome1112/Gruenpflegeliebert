/* Mobile Kontaktleiste: erscheint erst, wenn die Hero-Buttons aus dem Bild sind,
   und verschwindet wieder am Kontaktbereich (dort steht alles ohnehin). */
(() => {
  const dock = document.querySelector("[data-call-dock]");
  const hero = document.querySelector(".hero");
  const contact = document.querySelector("#kontakt");
  if (!dock || !hero || !contact || !("IntersectionObserver" in window)) return;
  let pastHero = false, atContact = false;
  const set = () => { dock.dataset.visible = String(pastHero && !atContact); };
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting; set(); }).observe(hero);
  new IntersectionObserver(([e]) => { atContact = e.isIntersecting; set(); }, { threshold: 0.15 }).observe(contact);
  set();
})();
