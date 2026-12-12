using CounterQuote.Api.Data;
using CounterQuote.Api.Quoting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CounterQuote.Api.Controllers;

[ApiController]
[Route("api")]
public class QuotesController(AppDbContext db) : ControllerBase
{
    [HttpGet("price-book")]
    public Task<IReadOnlyList<RateItem>> GetRates(CancellationToken token) => PriceBook.Read(db, token);

    [HttpPut("price-book")]
    public async Task<ActionResult<IReadOnlyList<RateItem>>> UpdateRates(PriceBookUpdate update, CancellationToken token)
    {
        string? error = PriceBook.Validate(update.Rates);
        if (error is not null)
            return BadRequest(new { message = error });

        await using var transaction = await db.Database.BeginTransactionAsync(token);
        foreach (var (id, amount) in update.Rates)
        {
            // Atomic upsert prevents a concurrent first save from racing an insert.
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO Rates (Id, Amount) VALUES ({id}, {amount}) ON CONFLICT(Id) DO UPDATE SET Amount = excluded.Amount",
                token);
        }
        var book = await PriceBook.Read(db, token);
        await transaction.CommitAsync(token);
        return Ok(book);
    }

    [HttpPost("quotes/preview")]
    public async Task<QuotePreview> Preview(QuoteDesign design, CancellationToken token) =>
        QuoteCalculator.Build(design, await PriceBook.Read(db, token));
}
