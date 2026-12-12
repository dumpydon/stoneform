using CounterQuote.Api.Quoting;

namespace CounterQuote.Api.Tests;

public class QuoteCalculatorTests
{
    [Fact]
    public void Radii_clips_and_bumpouts_update_the_outline_and_itemized_quote()
    {
        var design = new QuoteDesign
        {
            Shape = "rect", Width = 96, Depth = 24,
            CornerDetails = new() { [0] = new("round", 3), [3] = new("clip", 3) },
            EdgeDetails = new() { ["front"] = new("box", 20, 4, 50) }
        };
        var quote = QuoteCalculator.Build(design, PriceBook.Defaults);

        Assert.Empty(quote.Findings);
        Assert.InRange(quote.Area * 144, 2377.5m, 2377.7m);
        Assert.Equal(28, quote.Outline.Max(point => point.Y));
        Assert.Contains(quote.Corners, corner => corner.Kind == "clip" && corner.Size == 3);
        Assert.Contains(quote.Lines, line => line.Code == "bump");
        Assert.Contains(quote.Lines, line => line.Code == "clip");
        Assert.Single(quote.Pieces);
    }

    [Fact]
    public void The_right_L_and_U_split_into_their_cuttable_runs()
    {
        var design = new QuoteDesign { Shape = "l-right", Width = 96, Depth = 24, RightRun = 78 };
        var right = QuoteCalculator.Build(design, PriceBook.Defaults);
        Assert.Empty(right.Findings);
        Assert.Equal(2, right.Pieces.Count);
        Assert.Equal("Right return", right.Pieces[1].Name);
        Assert.True(right.Pieces[1].Outline.All(point => point.X >= 72));

        var withReturn = QuoteCalculator.Build(design with { Shape = "u", LeftRun = 72 }, PriceBook.Defaults);
        Assert.Empty(withReturn.Findings);
        Assert.Equal(3, withReturn.Pieces.Count);
        decimal pieceInches = withReturn.Pieces.Sum(piece => Math.Abs(piece.Outline.Select((at, i) =>
        {
            var next = piece.Outline[(i + 1) % piece.Outline.Count];
            return at.X * next.Y - at.Y * next.X;
        }).Sum()) / 2);
        Assert.Equal(withReturn.Area, pieceInches / 144);
    }

    [Fact]
    public void A_notch_cannot_remove_the_required_stone_around_a_sink()
    {
        var design = new QuoteDesign
        {
            Shape = "rect", Width = 96, Depth = 24,
            EdgeDetails = new() { ["back"] = new("notch", 16, 5, 50) },
            Cutouts = [new("sink", "sink", 48, 12, 28, 16)]
        };
        var quote = QuoteCalculator.Build(design, PriceBook.Defaults);
        Assert.Null(quote.Total);
        Assert.Contains(quote.Findings, finding => finding.CutoutId == "sink");
    }

    [Fact]
    public void Showroom_placement_preserves_the_measured_quote_and_loads_for_legacy_jobs()
    {
        var original = System.Text.Json.JsonSerializer.Deserialize<QuoteDesign>("{}")!;
        Assert.Equal("back-wall", original.Placement);
        QuotePreview quote = QuoteCalculator.Build(original, PriceBook.Defaults);
        foreach (string placement in new[] { "left-corner", "right-corner", "island" })
        {
            QuotePreview moved = QuoteCalculator.Build(original with { Placement = placement }, PriceBook.Defaults);
            Assert.Equal(quote.Total, moved.Total);
            Assert.Equal(quote.Outline, moved.Outline);
        }
        Assert.Null(QuoteCalculator.Build(original with { Placement = "invalid" }, PriceBook.Defaults).Total);
    }

    [Theory]
    [InlineData("rect", 16)]
    [InlineData("l", 24)]
    [InlineData("u", 36)]
    public void Shared_corner_area_is_counted_once(string shape, int squareFeet)
    {
        var design = new QuoteDesign { Shape = shape, Width = 96, Depth = 24, LeftRun = 72, RightRun = 96 };
        QuotePreview result = QuoteCalculator.Build(design, PriceBook.Defaults);
        Assert.Empty(result.Findings);
        Assert.Equal(squareFeet, result.Area);
        Assert.Equal(squareFeet * 88, result.Total);
    }

    [Fact]
    public void Only_selected_finished_segments_and_corners_are_charged()
    {
        var design = new QuoteDesign
        {
            Shape = "l", Width = 96, Depth = 24, LeftRun = 72,
            Edges = new() { ["front"] = "bevel" },
            Corners = [2],
            Cutouts = [new("sink", "sink", 50, 12, 28, 16)]
        };
        QuotePreview result = QuoteCalculator.Build(design, PriceBook.Defaults);
        Assert.Equal(24, result.Area);
        Assert.Equal(6, Assert.Single(result.Lines, line => line.Label == "Beveled edge").Quantity);
        Assert.Equal("wall", result.Edges.First().Profile);
        Assert.Equal(2375, result.Total);
    }

    [Fact]
    public void Valid_footprints_can_span_a_join_but_cannot_span_the_U_opening()
    {
        var design = new QuoteDesign { Shape = "u", Width = 96, Depth = 24, LeftRun = 72, RightRun = 72 };
        var valid = design with { Cutouts = [new("a", "sink", 12, 25, 16, 28)] };
        Assert.Empty(QuoteCalculator.Build(valid, PriceBook.Defaults).Findings);
        var invalid = design with { Cutouts = [new("b", "sink", 36, 27, 28, 18)] };
        Assert.Null(QuoteCalculator.Build(invalid, PriceBook.Defaults).Total);
    }

    [Fact]
    public void Rejects_overlapping_cutouts_and_interior_corner_work()
    {
        var design = new QuoteDesign
        {
            Shape = "l", Width = 96, Depth = 24, LeftRun = 72,
            Corners = [3], Cutouts = [new("a", "sink", 40, 12, 28, 16), new("b", "cooktop", 61, 12, 28, 19)]
        };
        QuotePreview quote = QuoteCalculator.Build(design, PriceBook.Defaults);
        Assert.Null(quote.Total);
        Assert.Contains(quote.Findings, finding => finding.CutoutId == "b");
        Assert.Contains(quote.Findings, finding => finding.Message.Contains("outside corners"));
    }

    [Fact]
    public void Money_matches_the_displayed_billable_quantity_and_editable_rate()
    {
        var book = PriceBook.Apply(new Dictionary<string, decimal> { ["calacatta"] = 92.15m });
        QuotePreview result = QuoteCalculator.Build(new QuoteDesign(), book);
        Line material = result.Lines.First();
        Assert.Equal(28.42m, material.Quantity);
        Assert.Equal(92.15m, material.Rate);
        Assert.Equal(2618.90m, material.Amount);
        Assert.Equal(result.Lines.Sum(line => line.Amount), result.Total);
    }
}
