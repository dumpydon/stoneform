namespace CounterQuote.Api.Quoting;

public static class QuoteCalculator
{
    private static readonly Segment Back = new("back", "Back wall", true);
    private static readonly Segment Front = new("front", "Front run");
    private static readonly Segment LeftEnd = new("left-end", "Left end");
    private static readonly Segment RightEnd = new("right-end", "Right end");
    private static readonly Segment LeftWall = new("left-wall", "Left wall", true);
    private static readonly Segment RightWall = new("right-wall", "Right wall", true);
    private static readonly Segment LeftInside = new("left-inside", "Left return");
    private static readonly Segment RightInside = new("right-inside", "Right return");

    public static QuotePreview Build(QuoteDesign design, IReadOnlyList<RateItem> book)
    {
        string? dimensionError = ValidateDimensions(design);
        if (dimensionError is not null)
            return new([], [], [], [], [new(null, dimensionError)], 0, 0, [], null, []);

        decimal w = design.Width, d = design.Depth, l = design.LeftRun, r = design.RightRun;
        (Point[], Run[], Segment[]) geometry = design.Shape switch
        {
            "rect" => ([new(0, 0), new(w, 0), new(w, d), new(0, d)],
                [new(0, 0, w, d)], [Back, RightEnd, Front, LeftEnd]),
            "l" => ([new(0, 0), new(w, 0), new(w, d), new(d, d), new(d, l), new(0, l)],
                [new(0, 0, w, d), new(0, d, d, l - d)],
                [Back, RightEnd, Front, LeftInside, LeftEnd, LeftWall]),
            "l-right" => ([new(0, 0), new(w, 0), new(w, r), new(w - d, r), new(w - d, d), new(0, d)],
                [new(0, 0, w, d), new(w - d, d, d, r - d)],
                [Back, RightWall, RightEnd, RightInside, Front, LeftEnd]),
            _ => ([new(0, 0), new(w, 0), new(w, r), new(w-d, r), new(w-d, d), new(d, d), new(d, l), new(0, l)],
                [new(0, 0, w, d), new(0, d, d, l - d), new(w-d, d, d, r - d)],
                [Back, RightWall, RightEnd, RightInside, Front, LeftInside, LeftEnd, LeftWall])
        };

        var (outline, runs, segments) = geometry;
        var rates = book.ToDictionary(rate => rate.Id);
        var findings = new List<Finding>();
        if (design.Placement is not ("back-wall" or "left-corner" or "right-corner" or "island"))
            findings.Add(new(null, "Choose a showroom placement."));
        if (ValidateSlab(design.Slab) is string slabError)
            findings.Add(new(null, slabError));

        bool advanced = (design.CornerDetails?.Count ?? 0) + (design.EdgeDetails?.Count ?? 0) > 0;
        var contour = CountertopProfile.Build(design, outline, segments, findings);
        var edges = new List<Edge>();
        var chosenEdges = design.Edges ?? [];
        if (chosenEdges.Keys.Any(id => !segments.Any(segment => segment.Id == id)))
            findings.Add(new(null, "An edge selection does not match this layout."));
        for (int i = 0; i < segments.Length; i++)
        {
            var segment = segments[i];
            var arc = contour.Edges[i];
            string profile = chosenEdges.GetValueOrDefault(segment.Id, segment.Wall ? "wall" : "eased");
            if (profile != "wall" && (profile is null || !rates.TryGetValue(profile, out var rate) || rate.Group != "edge"))
            {
                findings.Add(new(null, $"Choose an available profile for {segment.Name.ToLowerInvariant()}."));
                profile = segment.Wall ? "wall" : "eased";
            }
            Point a = outline[i], b = outline[(i + 1) % outline.Length];
            decimal inches = advanced ? arc.Inches : Math.Abs(a.X - b.X) + Math.Abs(a.Y - b.Y);
            edges.Add(new(segment.Id, segment.Name, arc.From, arc.To, inches, profile, arc.Path, segment.Wall));
        }

        var cutouts = design.Cutouts ?? [];
        ValidateCutouts(cutouts, contour, findings);
        RateItem? material = design.Material is not null ? rates.GetValueOrDefault(design.Material) : null;
        if (material is null || material.Group != "material")
            findings.Add(new(null, "Choose a material from the price book."));

        decimal area = advanced ? Math.Round((decimal)contour.Polygon.Area, 7) / 144 : runs.Sum(run => run.Area) / 144;
        decimal exposed = edges.Where(edge => edge.Profile != "wall").Sum(edge => edge.Inches) / 12;
        if (findings.Count > 0)
            return new(contour.Outline, runs, edges, contour.Corners, findings, area, exposed, [], null, []);

        var lines = new List<Line> { ToLine(material!, area) };
        lines.AddRange(edges.Where(edge => edge.Profile != "wall").GroupBy(edge => edge.Profile)
            .Select(group => ToLine(rates[group.Key], group.Sum(edge => edge.Inches) / 12, rates[group.Key].Name + " edge")));
        lines.AddRange(contour.Corners.Where(corner => corner.Selected).GroupBy(corner => corner.Kind)
            .Select(group => ToLine(rates[group.Key], group.Count())));
        lines.AddRange((design.EdgeDetails ?? []).Values.Where(detail => detail is not null)
            .GroupBy(detail => detail.Kind switch { "bow" or "inset-bow" => "arc", "notch" => "notch", _ => "bump" })
            .Select(group => ToLine(rates[group.Key], group.Count())));
        lines.AddRange(cutouts.GroupBy(cutout => cutout.Kind).Select(group => ToLine(rates[group.Key], group.Count())));
        return new(contour.Outline, runs, edges, contour.Corners, findings, area, exposed, lines, lines.Sum(line => line.Amount),
            CountertopProfile.Split(contour, design, cutouts));
    }

    private static string? ValidateDimensions(QuoteDesign design)
    {
        if (design.Shape is not ("rect" or "l" or "l-right" or "u"))
            return "Choose Straight, Left L, Right L, or U-shape.";
        if (design.Width is < 18 or > 192 || design.Depth is < 12 or > 48)
            return "Use a width of 18–192 inches and a depth of 12–48 inches.";
        if ((design.Shape is "l" or "l-right") && design.Width - design.Depth < 8)
            return "Make the back run at least 8 inches wider than the counter depth.";
        if (design.Shape == "u" && design.Width - 2 * design.Depth < 24)
            return "Leave at least 24 inches of open space between the two returns.";
        if ((design.Shape is "l" or "u") && (design.LeftRun < design.Depth + 8 || design.LeftRun > 112))
            return "Make the left run at least 8 inches longer than the counter depth and at most 112 inches.";
        if ((design.Shape is "l-right" or "u") && (design.RightRun < design.Depth + 8 || design.RightRun > 112))
            return "Make the right run at least 8 inches longer than the counter depth and at most 112 inches.";
        return null;
    }

    private static string? ValidateSlab(SlabSettings? slab)
    {
        if (slab is null) return null;
        if (slab.Width is < 24 or > 200 || slab.Height is < 18 or > 140 || slab.Trim is < 0 or > 4 || slab.Kerf is < 0 or > 1 ||
            slab.Mode is not ("runs" or "whole"))
            return "Enter supported slab dimensions, trim, and cutting clearance.";
        if (slab.Photo is not null && (slab.Photo.Length > 900000 || !slab.Photo.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal)))
            return "Use a JPEG inventory photo under 675 KB.";
        if ((slab.Placements?.Count ?? 0) > 12 ||
            (slab.Placements ?? []).Any(piece => piece is null || piece.Slab is < 0 or > 7 || piece.X is < -200 or > 400 ||
                piece.Y is < -140 or > 280 || piece.Rotation is < 0 or >= 360))
            return "Check the piece positions on the slab.";
        return null;
    }

    private static void ValidateCutouts(List<Cutout> cutouts, CountertopProfile contour, List<Finding> findings)
    {
        if (cutouts.Count > 4)
        {
            findings.Add(new(null, "Add up to four cutouts per countertop."));
            return;
        }
        var placed = new List<Run>();
        var ids = new HashSet<string>();
        foreach (var cutout in cutouts)
        {
            if (cutout is null)
            {
                findings.Add(new(null, "A cutout is missing."));
                continue;
            }
            if (string.IsNullOrWhiteSpace(cutout.Id) || !ids.Add(cutout.Id))
            {
                findings.Add(new(cutout.Id, "Each cutout needs a unique ID."));
                continue;
            }
            if (cutout.Kind is not ("sink" or "cooktop") || cutout.Width is < 8 or > 40 || cutout.Depth is < 8 or > 30 ||
                cutout.X is < -18 or > 210 || cutout.Y is < 0 or > 130)
            {
                findings.Add(new(cutout.Id, "Use a sink or cooktop from 8–40 inches wide and 8–30 inches deep, within the plan."));
                continue;
            }
            var bounds = new Run(cutout.X - cutout.Width / 2, cutout.Y - cutout.Depth / 2, cutout.Width, cutout.Depth);
            var clearance = new Run(bounds.X - 2, bounds.Y - 2, bounds.Width + 4, bounds.Depth + 4);
            if (!contour.Polygon.Covers(CountertopProfile.Rectangle(clearance)))
                findings.Add(new(cutout.Id, "Move the cutout to leave 2 inches of stone around it."));
            else if (placed.Any(run => run.Overlap(clearance) > 0))
                findings.Add(new(cutout.Id, "Leave at least 2 inches between cutouts."));
            placed.Add(bounds);
        }
    }

    private static Line ToLine(RateItem rate, decimal quantity, string? label = null)
    {
        decimal billable = decimal.Round(quantity, 2, MidpointRounding.AwayFromZero);
        return new(rate.Id, label ?? rate.Name, billable, rate.Unit, rate.Rate,
            decimal.Round(billable * rate.Rate, 2, MidpointRounding.AwayFromZero));
    }
}
