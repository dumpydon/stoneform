# StoneForm take-home answers

- **Name:** Piyush Agarwal
- **Email** (the one you applied with):

## 1. What did you need to research, and how did you do it?

The project compared how two U.S. fabricators structure quotes. They charge by area for stone or fabrication, by length for upgraded edges, and by the opening for sink or cooktop work. Granite Mill's example also shows why the square footage of a counter and the amount of stock that a shop needs to buy can differ. [Granite Mill rate sheet](https://206granite.com/express-pricing/) · [Top Masters pricing and completed jobs](https://www.topmastersllc.com/pricing)

## 2. How did you decide what to charge for, and how?

The starting price is the gross area of the shaped counter, including cutout space, times the selected stone's rate. That rate includes standard fabrication. Upgraded exposed edges use linear feet, and corners, bumps, and cutouts are priced per item. The editable price book uses sample USD rates, and the quote adds the rounded line items before tax.

## 3. How did you use AI? Where did it help, and how did you lead it?

I set the product direction around a measured 2D plan with live pricing, then asked for a 3D showroom that responds to the same design, a slab cutting view, and a printable customer quote. I reviewed the interface and steered details including kitchen placement, material choices, and the PDF layout. Codex handled the implementation, helped research the pricing assumptions, and ran the builds, tests, and browser checks. ImageGen made the showroom textures and editorial kitchen imagery.

## 4. What would you ask an industry expert to check or improve this?

I'd give a fabricator a recent L- or U-shaped job and compare this estimate with their actual quote. I'd ask which edges they would polish, where they would place seams to preserve the veining, and what minimum distance they require between cutouts and edges for the chosen stone. That would tell me which rules should be built in and which belong in the shop's price book.

## 5. What did you leave out, and what would you work on next?

Freehand shapes, non-right-angle runs, and machine-ready cut files are outside the prototype. The slab view is a planning aid. I'd next validate seam placement and slab yield with a fabricator, then add optional whole-slab pricing, templating, and installation as separate charges.

## How to run it

Install the .NET 8 SDK and Node.js 22.12 or later in the Node 22 line. From the unzipped project folder, use two terminals.

```sh
cd backend/CounterQuote.Api
dotnet run
```

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The API applies the SQLite migrations and creates the database on first run. If you already use Docker, the original `docker compose up --build` setup is also included.

## What we should know to evaluate it

1. Open the [sample quote](http://localhost:5173/jobs/new?sample=1) in **2D plan**. Change the stone or a dimension and watch the itemized estimate update. Select **Shape tools** to try a corner radius or edge bump. Use a shape under **Start with a layout** in the studio to start with a clean rectangle, L, or U.
2. Switch to **Slab layout** to try **Auto layout** on the same outline. Switch to **3D showroom** to see the fixtures and stone in context, and try **Kitchen position** to move the layout.
3. Select **Save quote**, find it in **Saved quotes**, and use **Print quote** for the two-page estimate and blueprint. The 3D views rely on WebGL. The quote uses the current price book when you reopen it.

Run `dotnet test` from `backend` and `npm run build` from `frontend` to verify the backend and frontend.

## Screenshots

- [2D plan and live estimate](screenshots/01-countertop-plan.jpg)
- [Slab cutting layout](screenshots/02-slab-layout.jpg)
- [Full-screen 3D showroom](screenshots/03-showroom.jpg)
