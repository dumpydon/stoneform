using CounterQuote.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace CounterQuote.Api.Quoting;

public sealed record RateItem(string Id, string Name, string Group, string Unit, decimal Rate, string? Family = null);
public sealed record PriceBookUpdate(Dictionary<string, decimal> Rates);

public static class PriceBook
{
    // Illustrative USD prices informed by U.S. retail and fabrication rate sheets.
    public static readonly IReadOnlyList<RateItem> Defaults = [
        new("calacatta", "Calacatta Gold", "material", "sq ft", 88, "Quartz"),
        new("ivory", "Soft Ivory", "material", "sq ft", 72, "Quartz"),
        new("fog", "Fog Gray", "material", "sq ft", 68, "Quartz"),
        new("carrara", "Carrara White", "material", "sq ft", 105, "Marble"),
        new("noir", "Nero Marquina", "material", "sq ft", 122, "Marble"),
        new("granite", "Absolute Black", "material", "sq ft", 73, "Granite"),
        new("salt", "Salt & Pepper", "material", "sq ft", 59, "Granite"),
        new("taj", "Taj Mahal", "material", "sq ft", 118, "Quartzite"),
        new("sage", "Green Soapstone", "material", "sq ft", 91, "Soapstone"),
        new("sand", "Sandstone Beige", "material", "sq ft", 62, "Sintered stone"),
        new("eased", "Eased", "edge", "lin ft", 0),
        new("bevel", "Beveled", "edge", "lin ft", 10),
        new("bullnose", "Bullnose", "edge", "lin ft", 16),
        new("ogee", "Ogee", "edge", "lin ft", 25),
        new("round", "Rounded corner", "corner", "each", 18),
        new("clip", "Clipped corner", "corner", "each", 22),
        new("bump", "Bump-out shaping", "detail", "each", 42),
        new("arc", "Arced edge shaping", "detail", "each", 64),
        new("notch", "Edge notch", "detail", "each", 32),
        new("sink", "Undermount sink cutout", "cutout", "each", 185),
        new("cooktop", "Cooktop cutout", "cutout", "each", 105)
    ];

    private static readonly HashSet<string> Codes = Defaults.Select(item => item.Id).ToHashSet();

    public static IReadOnlyList<RateItem> Apply(IReadOnlyDictionary<string, decimal> rates) =>
        Defaults.Select(item => rates.TryGetValue(item.Id, out decimal rate) ? item with { Rate = rate } : item).ToArray();

    public static async Task<IReadOnlyList<RateItem>> Read(AppDbContext db, CancellationToken cancellationToken = default) =>
        Apply(await db.Rates.AsNoTracking().ToDictionaryAsync(rate => rate.Id, rate => rate.Amount, cancellationToken));

    public static string? Validate(IReadOnlyDictionary<string, decimal>? rates)
    {
        if (rates is null)
            return "A list of rates is required.";
        return rates.Any(rate => !Codes.Contains(rate.Key) || rate.Value is < 0 or > 10000 || decimal.Round(rate.Value, 2) != rate.Value)
            ? "Use an existing item and a price from $0 to $10,000 with at most two decimal places."
            : null;
    }
}
