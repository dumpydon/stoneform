using CounterQuote.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace CounterQuote.Api.Quoting;

public static partial class PriceBook
{
    public static async Task<IReadOnlyList<RateItem>> Read(AppDbContext db, CancellationToken cancellationToken = default) =>
        Apply(await db.Rates.AsNoTracking().ToDictionaryAsync(rate => rate.Id, rate => rate.Amount, cancellationToken));
}
