using System.Globalization;
using System.Windows.Data;

namespace EInvoice.App.Converters;

public class InvoiceNumberConverter : IValueConverter
{
    private static string ShortYear => DateTime.Now.ToString("yy");

    public object? Convert(object? value, Type targetType, object? parameter, CultureInfo culture)
    {
        return value is not int ? value : value.ToString()![2..].TrimStart('0');
    }

    public object? ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture)
    {
        if (value is not string) return value;
        return ShortYear + value.ToString()!.PadLeft(3, '0');
    }
}