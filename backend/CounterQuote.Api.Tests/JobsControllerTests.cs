using CounterQuote.Api.Controllers;
using CounterQuote.Api.Data;
using CounterQuote.Api.Models;
using CounterQuote.Api.Quoting;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace CounterQuote.Api.Tests;

public class JobsControllerTests : IDisposable
{
    private readonly SqliteConnection _connection = new("Data Source=:memory:");

    public JobsControllerTests()
    {
        _connection.Open();
        using AppDbContext db = CreateDb();
        db.Database.Migrate();
    }

    public void Dispose() => _connection.Dispose();

    private AppDbContext CreateDb() => new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_connection).Options);

    [Fact]
    public async Task Created_job_can_be_read_back()
    {
        using (AppDbContext db = CreateDb())
            await new JobsController(db).Create(new Job { CustomerName = "Rivera", Material = "Quartz" });

        using AppDbContext readDb = CreateDb();
        Job job = Assert.Single(await new JobsController(readDb).GetAll());
        Assert.Equal("Rivera", job.CustomerName);
        Assert.Equal("Quartz", job.Material);
    }

    [Fact]
    public async Task Updating_a_job_saves_the_changes_and_keeps_its_created_date()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Quartz", CreatedDate = new DateTime(2026, 1, 2) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job { CustomerName = "Rivera", Material = "Marble" });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("Marble", job.Material);
        Assert.Equal(new DateTime(2026, 1, 2), job.CreatedDate);
    }

    [Fact]
    public async Task Saved_design_survives_a_read_and_legacy_update()
    {
        using AppDbContext db = CreateDb();
        var controller = new JobsController(db);
        await controller.Create(new Job { CustomerName = "Taylor", Design = new QuoteDesign { Shape = "u", Width = 132, Material = "taj", Placement = "right-corner", CornerDetails = new() { [0] = new("clip", 3) }, Slab = new() { Mode = "whole", Placements = [new("P1", 0, 1, 2, 90)] } } });
        int id = db.Jobs.Single().Id;
        await controller.Update(id, new Job { CustomerName = "Taylor Kitchen", Material = "Taj Mahal" });

        using AppDbContext readDb = CreateDb();
        Job job = Assert.Single(await new JobsController(readDb).GetAll());
        Assert.Equal("Taylor Kitchen", job.CustomerName);
        Assert.Equal("u", job.Design?.Shape);
        Assert.Equal(132, job.Design?.Width);
        Assert.Equal("taj", job.Design?.Material);
        Assert.Equal("right-corner", job.Design?.Placement);
        Assert.Equal("clip", job.Design?.CornerDetails[0].Kind);
        Assert.Equal(90, job.Design?.Slab.Placements[0].Rotation);
    }
}
