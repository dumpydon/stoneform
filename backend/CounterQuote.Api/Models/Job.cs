using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;
using System.Text.Json.Serialization;
using CounterQuote.Api.Quoting;
using System.ComponentModel.DataAnnotations;

namespace CounterQuote.Api.Models;

public class Job
{
    private static readonly JsonSerializerOptions DesignOptions = new(JsonSerializerDefaults.Web);
    public int Id { get; set; }

    [Required]
    public string CustomerName { get; set; } = "";

    public string Material { get; set; } = "";

    [JsonIgnore]
    public string? DesignJson { get; set; }

    [NotMapped]
    public QuoteDesign? Design
    {
        get => DesignJson is null ? null : JsonSerializer.Deserialize<QuoteDesign>(DesignJson, DesignOptions);
        set => DesignJson = value is null ? null : JsonSerializer.Serialize(value, DesignOptions);
    }

    public DateTime CreatedDate { get; set; }
}
