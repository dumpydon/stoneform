namespace CounterQuote.Api.Quoting;

public sealed record QuoteDesign
{
    public string Shape { get; init; } = "l";
    public decimal Width { get; init; } = 108;
    public decimal Depth { get; init; } = 25.5m;
    public decimal LeftRun { get; init; } = 78;
    public decimal RightRun { get; init; } = 84;
    public string Material { get; init; } = "calacatta";
    public Dictionary<string, string> Edges { get; init; } = [];
    public List<int> Corners { get; init; } = [];
    public List<Cutout> Cutouts { get; init; } = [];
    public string Placement { get; init; } = "back-wall";
    public Dictionary<int, CornerDetail> CornerDetails { get; init; } = [];
    public Dictionary<string, EdgeDetail> EdgeDetails { get; init; } = [];
    public SlabSettings Slab { get; init; } = new();
}

public sealed record CornerDetail(string Kind, decimal Size);
public sealed record EdgeDetail(string Kind, decimal Width, decimal Depth, decimal Position);
public sealed record PlacedCut(string Id, int Slab, decimal X, decimal Y, decimal Rotation);
public sealed record SlabSettings
{
    public decimal Width { get; init; } = 124;
    public decimal Height { get; init; } = 74;
    public decimal Trim { get; init; } = .5m;
    public decimal Kerf { get; init; } = .1875m;
    public string Mode { get; init; } = "runs";
    public string? Photo { get; init; }
    public List<PlacedCut> Placements { get; init; } = [];
}

public sealed record Cutout(string Id, string Kind, decimal X, decimal Y, decimal Width, decimal Depth);
public sealed record Point(decimal X, decimal Y);
public sealed record Run(decimal X, decimal Y, decimal Width, decimal Depth)
{
    public decimal Area => Width * Depth;

    public decimal Overlap(Run other) =>
        Math.Max(0, Math.Min(X + Width, other.X + other.Width) - Math.Max(X, other.X)) *
        Math.Max(0, Math.Min(Y + Depth, other.Y + other.Depth) - Math.Max(Y, other.Y));
}

public sealed record Edge(string Id, string Name, int From, int To, decimal Inches, string Profile, IReadOnlyList<Point> Path, bool Wall);
public sealed record Corner(int Index, string Name, bool Selected, Point Position, bool Inside, string Kind, decimal Size);
public sealed record Finding(string? CutoutId, string Message);
public sealed record Line(string Code, string Label, decimal Quantity, string Unit, decimal Rate, decimal Amount);
public sealed record SlabPiece(string Id, string Name, IReadOnlyList<Point> Outline, IReadOnlyList<IReadOnlyList<Point>> Cutouts);

public sealed record QuotePreview(
    IReadOnlyList<Point> Outline,
    IReadOnlyList<Run> Runs,
    IReadOnlyList<Edge> Edges,
    IReadOnlyList<Corner> Corners,
    IReadOnlyList<Finding> Findings,
    decimal Area,
    decimal ExposedLength,
    IReadOnlyList<Line> Lines,
    decimal? Total,
    IReadOnlyList<SlabPiece> Pieces);
