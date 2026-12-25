# Elpris just nu

Mobilanpassad webbapp som visar spotpriset på el per kvart, idag och imorgon.

- SE4 som standard, byt till SE1–SE3
- Dra med fingret i grafen för att se priset vid olika tider
- Egen energiskatt, nätavgift, påslag och moms (sparas i webbläsaren)

## Publicera med GitHub Pages

1. Skapa ett nytt repository på GitHub.
2. Ladda upp alla filer i den här mappen till roten.
3. Gå till **Settings → Pages**, välj **Deploy from a branch**, `main` och `/ (root)`.
4. Efter någon minut finns appen på `https://<användarnamn>.github.io/<repo>/`.

Lägg till den på hemskärmen via webbläsarens delningsmeny.

## Kör lokalt

    python3 -m http.server 8000

## Data

Elpriser tillhandahålls av [Elpriset just nu.se](https://www.elprisetjustnu.se).
