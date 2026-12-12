using NetTopologySuite;
using NetTopologySuite.Geometries;

namespace CounterQuote.Api.Quoting;

internal sealed record Segment(string Id, string Name, bool Wall = false);
internal sealed record EdgeSpan(int From, int To, Point[] Path, decimal Inches);
internal sealed record CountertopProfile(Point[] Outline, EdgeSpan[] Edges, Corner[] Corners, Polygon Polygon)
{
    private static readonly GeometryFactory Factory = NtsGeometryServices.Instance.CreateGeometryFactory();
    private const decimal MinStraight = 2;

    public static CountertopProfile Build(QuoteDesign design, Point[] basePoints, Segment[] segments, List<Finding> findings)
    {
        var cornerDetails = design.CornerDetails ?? [];
        var edgeDetails = design.EdgeDetails ?? [];
        var legacyCorners = (design.Corners ?? []).ToHashSet();
        var inward = new bool[basePoints.Length];
        var choices = new CornerDetail?[basePoints.Length];
        var corners = new Corner[basePoints.Length];
        if (legacyCorners.Any(index => index < 0 || index >= basePoints.Length))
            findings.Add(new(null, "Only outside corners can be rounded with the legacy corner option."));
        if (cornerDetails.Keys.Any(index => index < 0 || index >= basePoints.Length))
            findings.Add(new(null, "A corner finish does not match this layout."));
        if (edgeDetails.Keys.Any(id => !segments.Any(segment => segment.Id == id)))
            findings.Add(new(null, "An edge shape does not match this layout."));

        for (int i = 0; i < basePoints.Length; i++)
        {
            Point before = basePoints[(i + basePoints.Length - 1) % basePoints.Length];
            Point at = basePoints[i], after = basePoints[(i + 1) % basePoints.Length];
            decimal turn = (at.X - before.X) * (after.Y - at.Y) - (at.Y - before.Y) * (after.X - at.X);
            inward[i] = turn < 0;
            var detail = cornerDetails.GetValueOrDefault(i);
            if (detail is null && legacyCorners.Contains(i))
            {
                if (inward[i])
                    findings.Add(new(null, "Only outside corners can be rounded with the legacy corner option."));
                else
                    detail = new CornerDetail("round", 1.5m);
            }
            if (detail is not null && (detail.Kind is not ("round" or "clip") || detail.Size is < .5m or > 24))
            {
                findings.Add(new(null, $"Corner {i + 1} needs a radius or clip from 0.5–24 inches."));
                detail = null;
            }
            choices[i] = detail;
            corners[i] = new(i, (inward[i] ? "Inside corner " : "Corner ") + (i + 1), detail is not null,
                at, inward[i], detail?.Kind ?? "square", detail?.Size ?? 0);
        }

        // Adjacent corner treatments must leave a straight section on their shared edge.
        for (int i = 0; i < basePoints.Length; i++)
        {
            int next = (i + 1) % basePoints.Length;
            decimal required = (choices[i]?.Size ?? 0) + (choices[next]?.Size ?? 0);
            if (required == 0 || required <= Length(basePoints[i], basePoints[next]) - MinStraight)
                continue;
            findings.Add(new(null, $"Reduce the corners next to {segments[i].Name.ToLowerInvariant()} so they leave 2 inches of straight edge."));
            choices[i] = choices[next] = null;
        }

        var cornerPaths = basePoints.Select((at, i) => CornerPath(
            basePoints[(i + basePoints.Length - 1) % basePoints.Length], at,
            basePoints[(i + 1) % basePoints.Length], choices[i], inward[i])).ToArray();
        var spans = new EdgeSpan[basePoints.Length];
        var outline = new List<Point>();

        for (int i = 0; i < basePoints.Length; i++)
        {
            int next = (i + 1) % basePoints.Length;
            Point start = cornerPaths[i][^1], end = cornerPaths[next][0];
            var path = EdgePath(start, end, segments[i], edgeDetails.GetValueOrDefault(segments[i].Id), design.Depth, findings);
            int from = outline.Count;
            outline.AddRange(path.Take(path.Length - 1));
            int to = outline.Count;
            outline.AddRange(cornerPaths[next].Take(cornerPaths[next].Length - 1));
            decimal inches = PathLength(path) + (PathLength(cornerPaths[i]) + PathLength(cornerPaths[next])) / 2;
            spans[i] = new(from, to, path, inches);
        }

        if (spans[^1].To == outline.Count)
            spans[^1] = spans[^1] with { To = 0 };

        var polygon = MakePolygon(outline);
        if (polygon.IsValid && polygon.Area > 0)
            return new(outline.ToArray(), spans, corners, polygon);

        findings.Add(new(null, "These corners and edge shapes overlap. Reduce or remove a detail."));
        var original = MakePolygon(basePoints);
        var baseline = basePoints.Select((point, i) =>
        {
            int next = (i + 1) % basePoints.Length;
            return new EdgeSpan(i, next, [point, basePoints[next]], Length(point, basePoints[next]));
        }).ToArray();
        return new(basePoints, baseline, corners, original);
    }

    public static Geometry Rectangle(Run bounds) =>
        Factory.ToGeometry(new Envelope((double)bounds.X, (double)(bounds.X + bounds.Width),
            (double)bounds.Y, (double)(bounds.Y + bounds.Depth)));

    public static IReadOnlyList<SlabPiece> Split(CountertopProfile profile, QuoteDesign design, List<Cutout> cutouts)
    {
        if (design.Shape == "rect") return [MakePiece("P1", "Main countertop", profile.Polygon, cutouts)];

        var boundary = profile.Polygon.EnvelopeInternal;
        decimal shoulder = (design.EdgeDetails ?? []).TryGetValue("front", out var bump) && bump is not null &&
            bump.Kind is "box" or "bow" or "chamfer" ? bump.Depth : 0;
        decimal seam = design.Depth + shoulder;
        // A seam sits beyond the edge of any nearby fixture.
        foreach (var cutout in cutouts.OrderBy(item => item.Y))
        {
            decimal end = cutout.Y + cutout.Depth / 2 + .25m;
            if (cutout.Y - cutout.Depth / 2 - .25m < seam && end > seam)
                seam = end;
        }
        double splitY = (double)seam;
        if (splitY >= boundary.MaxY - 1)
            return [MakePiece("P1", "Main countertop", profile.Polygon, cutouts)];

        (string Name, Envelope Bounds)[] areas = design.Shape == "u"
            ? [
                ("Back run", new(boundary.MinX, boundary.MaxX, boundary.MinY, splitY)),
                ("Left return", new(boundary.MinX, (double)(design.Width / 2), splitY, boundary.MaxY)),
                ("Right return", new((double)(design.Width / 2), boundary.MaxX, splitY, boundary.MaxY)),
            ]
            : [
                ("Back run", new(boundary.MinX, boundary.MaxX, boundary.MinY, splitY)),
                (design.Shape == "l-right" ? "Right return" : "Left return", new(boundary.MinX, boundary.MaxX, splitY, boundary.MaxY)),
            ];
        var pieces = new List<SlabPiece>();
        foreach (var (name, bounds) in areas)
        {
            var region = profile.Polygon.Intersection(Factory.ToGeometry(bounds));
            foreach (var polygon in Polygons(region).Where(item => item.Area > .01))
                pieces.Add(MakePiece("P" + (pieces.Count + 1), name, polygon, cutouts));
        }
        return pieces;
    }

    private static SlabPiece MakePiece(string id, string name, Polygon polygon, List<Cutout> cutouts)
    {
        var holes = new List<IReadOnlyList<Point>>();
        foreach (var cutout in cutouts)
        {
            var bounds = new Run(cutout.X - cutout.Width / 2, cutout.Y - cutout.Depth / 2, cutout.Width, cutout.Depth);
            foreach (var hole in Polygons(polygon.Intersection(Rectangle(bounds))).Where(item => item.Area > .01))
                holes.Add(Points(hole));
        }
        return new(id, name, Points(polygon), holes);
    }

    private static IEnumerable<Polygon> Polygons(Geometry geometry)
    {
        if (geometry is Polygon polygon) yield return polygon;
        else if (geometry is GeometryCollection collection)
            for (int index = 0; index < collection.NumGeometries; index++)
                foreach (var part in Polygons(collection.GetGeometryN(index))) yield return part;
    }

    private static Point[] Points(Polygon polygon)
    {
        var points = polygon.ExteriorRing.Coordinates;
        return points.Take(points.Length - 1).Select(p => new Point(Decimal(p.X), Decimal(p.Y))).ToArray();
    }

    private static Polygon MakePolygon(IReadOnlyList<Point> points) =>
        Factory.CreatePolygon(points.Append(points[0]).Select(p => new Coordinate((double)p.X, (double)p.Y)).ToArray());

    private static Point[] CornerPath(Point before, Point at, Point after, CornerDetail? detail, bool inward)
    {
        if (detail is null) return [at];
        Point start = Move(at, before, detail.Size), end = Move(at, after, detail.Size);
        if (detail.Kind == "clip") return [start, end];
        decimal cx = start.X + end.X - at.X, cy = start.Y + end.Y - at.Y;
        double initialAngle = Math.Atan2((double)(start.Y - cy), (double)(start.X - cx));
        var points = new List<Point> { start };
        for (int i = 1; i < 32; i++)
        {
            double angle = initialAngle + (inward ? -1 : 1) * Math.PI * i / 64;
            points.Add(new(cx + detail.Size * Decimal(Math.Cos(angle)), cy + detail.Size * Decimal(Math.Sin(angle))));
        }
        points.Add(end);
        return points.ToArray();
    }

    private static Point[] EdgePath(Point start, Point end, Segment segment, EdgeDetail? detail, decimal counterDepth, List<Finding> findings)
    {
        if (detail is null) return [start, end];
        decimal length = Length(start, end);
        bool inward = detail.Kind is "notch" or "inset-bow";
        if (detail.Kind is not ("box" or "bow" or "chamfer" or "notch" or "inset-bow") ||
            detail.Width < 4 || detail.Width > length - 2 || detail.Depth is < .5m or > 18 ||
            detail.Position is < 0 or > 100 || (inward && detail.Depth > counterDepth - 6) ||
            (!inward && segment.Wall))
        {
            findings.Add(new(null, $"Adjust the shape on {segment.Name.ToLowerInvariant()}. Leave 1 inch at each end, use a depth of 0.5–18 inches, and only extend room-facing edges."));
            return [start, end];
        }

        decimal from = 1 + (length - detail.Width - 2) * detail.Position / 100;
        decimal dx = (end.X - start.X) / length, dy = (end.Y - start.Y) / length;
        decimal projection = inward ? -detail.Depth : detail.Depth;
        Point At(decimal offset, decimal outwards) => new(start.X + dx * offset + dy * outwards, start.Y + dy * offset - dx * outwards);
        var path = new List<Point> { start, At(from, 0) };
        if (detail.Kind is "bow" or "inset-bow")
        {
            for (int i = 1; i < 40; i++)
            {
                decimal fraction = i / 40m;
                path.Add(At(from + detail.Width * fraction, projection * 4 * fraction * (1 - fraction)));
            }
        }
        else
        {
            decimal inset = detail.Kind == "chamfer" ? Math.Min(detail.Width / 4, detail.Depth) : 0;
            path.Add(At(from + inset, projection));
            path.Add(At(from + detail.Width - inset, projection));
        }
        path.AddRange([At(from + detail.Width, 0), end]);
        return path.ToArray();
    }

    private static Point Move(Point from, Point to, decimal length) =>
        new(from.X + Math.Sign(to.X - from.X) * length, from.Y + Math.Sign(to.Y - from.Y) * length);

    private static decimal Length(Point a, Point b) =>
        (decimal)Math.Sqrt((double)((b.X - a.X) * (b.X - a.X) + (b.Y - a.Y) * (b.Y - a.Y)));

    private static decimal PathLength(Point[] points) =>
        points.Skip(1).Select((point, index) => Length(points[index], point)).Sum();

    private static decimal Decimal(double value) => Math.Round((decimal)value, 7);
}
