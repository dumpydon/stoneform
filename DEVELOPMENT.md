# Working in this project

A .NET API with a SQLite database, and a React + TypeScript frontend. The task is in `README.md`.

## Where things are

```
backend/CounterQuote.Api/
  Models/        what is stored; one class per table
  Data/          AppDbContext: one DbSet per table
  Migrations/    generated database changes; don't edit by hand
  Controllers/   the API; returns the models directly
  Program.cs     startup; applies migrations, adds two sample jobs
backend/CounterQuote.Api.Tests/   xUnit tests on an in-memory SQLite database
frontend/src/
  api.ts         types and calls to the API
  pages/         one file per screen
  main.tsx       routes
data/app.db      the database, created on first run
```

The web app runs on port 5173 and the API on 5080. Vite sends `/api` to the API. Try API calls at http://localhost:5080/swagger.

## Commands

| Task | Where | Command |
|---|---|---|
| Run the API | `backend/CounterQuote.Api` | `dotnet run` |
| Run the web app | `frontend` | `npm install`, then `npm run dev` |
| Run the tests | `backend` | `dotnet test` |
| Check the frontend | `frontend` | `npm run build` |
| Change the database | `backend/CounterQuote.Api` | `dotnet tool restore`, then `dotnet ef migrations add <Name>` |

With Docker instead, from the project folder: `docker compose up --build`, `docker compose run --rm api dotnet test ..`, `docker compose run --rm api dotnet ef migrations add <Name>`, `docker compose restart api`. Changes in `frontend/src` show up by themselves. After adding an npm package, run `docker compose up --build` again.

## Changing what gets saved

The database is SQLite, in `data/app.db`. To add a field:

1. Add the property to the class in `Models/`. A required field needs a default value, so existing rows stay valid.
2. Create a migration.
   - Without Docker: stop the API (Windows locks its files while it runs), then from `backend/CounterQuote.Api` run `dotnet tool restore` and `dotnet ef migrations add <Name>`.
   - With Docker: from the project folder run `docker compose run --rm api dotnet ef migrations add <Name>`. No need to stop it.
3. Add the field to the type in `frontend/src/api.ts`, then use it in the screen.
4. Run the tests. They fail if a model change has no migration.
5. Start the API again (`docker compose restart api` with Docker). It applies the migration and keeps saved data.

For a new table: add a class in `Models/`, add a `DbSet` in `Data/AppDbContext.cs`, then do the same. `JobsController` handles only the job itself, so related tables need changes there:

- Reading: replace `FindAsync` with a query that uses `.Include(...)`.
- Updating: `SetValues` skips lists, so add, change and remove the related rows yourself.
- In the related class, keep `JobId` and leave out a `Job` property, which would make the JSON loop.

`PUT` replaces the whole job, so send every field.

Never change the database structure by hand; always use a migration.

To look at the data, open `data/app.db` in DB Browser for SQLite (https://sqlitebrowser.org). To start over, stop the app and delete every file in `data` that starts with `app.db`.

## Using StoneForm locally

Open the studio at http://127.0.0.1:5173. **View sample in 3D** opens a measured L-shaped plan, an undermount sink, a gas cooktop, and example edge and corner work. The five featured kitchens rotate every five seconds. Selecting a swatch changes the layout previews and the starting stone for a new quote. The stone library groups finishes by family and shows rates from the local price book.

- Choose Straight, Left L, Right L, or U-shape. Edit the run lengths and depth in inches. In **Shape tools**, select corners for radii or clips, and select an edge for a rectangular, clipped, or arced bump-out, notch, or inward arc. Move cutouts on the plan or enter their center offsets. The preview checks stone clearance against the shaped outline.
- Open **Slab layout** to plan whole pieces or separate runs. Enter stock dimensions, trim, and saw kerf, then use **Auto layout** or drag and rotate the pieces manually. Upload an inventory slab photo to see exactly which part of the stone each piece uses. A fitted layup carries those stone sections into the plan and showroom. The layout shows overlapping and out-of-stock pieces. Slab settings save with the job.
- Switch to **3D showroom** to see the measured slab in the apartment. Focus the preview, then use WASD or the arrow keys to walk and drag to look. Camera shortcuts show the counter, full room, living area, dining area, and overhead view. Use **Kitchen position** to stage the same measured design against the back wall, in either corner, or as a freestanding center island. The cabinets and ventilation adapt to the position. **Full screen** expands the walkthrough with its camera and placement controls. The position saves with the quote.
- Edit the current shop rates in **Price book**. The same rates drive both views and apply when a saved quote is reopened. Quotes are local estimates in USD before tax.
- **Save quote** stores the layout and selections in SQLite. A draft survives a refresh in the same browser tab.
- **Print quote** in Saved quotes opens a two-page Letter PDF using the saved plan and current price book. The editor can also print a valid draft. The first page has an itemized estimate and a large showroom render. The second has four additional views and a dimensioned blueprint with labeled cutouts. Use the PDF viewer’s print button or **Download PDF** to save a copy.

### Pricing assumptions

The sample price book uses gross countertop area, including the space occupied by a sink or cooktop cutout. Base rates cover material and standard fabrication. Advanced contours update the measured area and edge lengths. Exposed edge upgrades are measured in linear feet. Corner, contour, and cutout fabrication are priced per item. Each billable quantity is rounded to two decimal places. The total adds the displayed line amounts.

The [Home Depot countertop guide](https://www.homedepot.com/services/c/cost-install-countertops/6228e49a9/), [Granite Mill’s rate sheet](https://206granite.com/express-pricing/), and [Top Masters’ pricing calculator](https://www.topmastersllc.com/pricing) informed the sample rates and units. Actual slab yield, seams, installation, and local tax require a site-specific quote.

### Visual assets

The original local WebP images were created with built-in ImageGen. The prompts called for panoramic daylight photographs of American kitchens with Calacatta Gold, Nero Marquina, Taj Mahal, green soapstone and Carrara White islands, a portrait re-composition of the Calacatta kitchen, overhead swatches of the priced stone surfaces under neutral light, an upper-floor apartment panorama, overhead photography of a faded wool rug, an olive and copper abstract painting, and vertically grained walnut. The interactive geometry, furniture, cabinetry, controls, and pricing are implemented in code.
