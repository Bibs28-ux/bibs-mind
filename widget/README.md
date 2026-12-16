# Widget Bib's mind pentru iPhone

Un widget pe ecranul principal care citește datele tale sincronizate din Bib's mind: taskurile de azi, obiectivele săptămânii (în mărimea mare), câte zile mai ai până schimbi lentilele, ziua din ciclu și starea de azi. Se actualizează cam la fiecare 30 de minute. Dacă îl atingi, se deschide aplicația.

Widgetul doar citește. Bifezi lucrurile tot în aplicație, iar widgetul le arată la următoarea actualizare.

## Instalare (o singură dată)

1. Instalează **Scriptable** din App Store (e gratuită).
2. Deschide Scriptable, apasă **+**, apoi lipește tot conținutul fișierului `bibs-mind-widget.js`. Numește scriptul „Bib's mind”.
3. Apasă ▶︎ (Run). Scriptul îți cere emailul cu care intri în Bib's mind și îți trimite un cod.
4. Scrie codul din email. Dacă ai primit doar un link, ține apăsat pe el, alege „Copiază”, apoi lipește-l. Nu-l deschide.
5. Pe ecranul principal: ține apăsat → **Editează** → **Adaugă widget** → **Scriptable** → alege mărimea mică, medie sau mare.
6. Ține apăsat pe widget → **Editează widgetul** → la *Script* alege „Bib's mind”.

Sesiunea se păstrează doar pe telefonul tău, în Keychain-ul iOS. Nu apare în cod și nici pe GitHub.

## Bine de știut

- Datele se văd și pe ecranul blocat dacă pui widgetul acolo. Scriptable nu le poate ascunde.
- Dacă scrie „Deschide scriptul în Scriptable ca să te conectezi”, sesiunea a expirat. Rulează scriptul din nou (pasul 3).
- Ca să ieși din cont pe telefon: rulează scriptul în Scriptable și alege **Ieși din cont**.
- Dacă aplicația are altă adresă decât `https://bibs28-ux.github.io/bibs-mind/`, schimbă `APP_URL` la începutul scriptului.
