using System.Runtime.InteropServices.JavaScript;
using System.Text.Json;
using System.Text.Json.Serialization;
using CounterQuote.Api.Quoting;

public static partial class Program
{
    public static void Main() { }

    [JSExport]
    public static string Rates() => JsonSerializer.Serialize(PriceBook.Defaults, QuoteJson.Default.IReadOnlyListRateItem);

    [JSExport]
    public static string Preview(string design, string rates)
    {
        var plan = JsonSerializer.Deserialize(design, QuoteJson.Default.QuoteDesign)!;
        var book = JsonSerializer.Deserialize(rates, QuoteJson.Default.IReadOnlyListRateItem)!;
        return JsonSerializer.Serialize(QuoteCalculator.Build(plan, book), QuoteJson.Default.QuotePreview);
    }
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(QuoteDesign))]
[JsonSerializable(typeof(IReadOnlyList<RateItem>))]
[JsonSerializable(typeof(QuotePreview))]
internal partial class QuoteJson : JsonSerializerContext { }
