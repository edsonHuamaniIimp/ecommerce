param([Parameter(Mandatory)][string]$Docx, [Parameter(Mandatory)][string]$Pdf)
# Abre el .docx en una instancia propia de Word, actualiza el indice, lo guarda y lo exporta a PDF.
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
try {
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($Docx, $false, $false, $false)
  foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
  $doc.RemovePersonalInformation = $true
  $doc.Save()
  # 17 = PDF; marcadores a partir de los titulos (1) y etiquetas de accesibilidad.
  $doc.ExportAsFixedFormat($Pdf, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true, $true, $false)
  "paginas: " + $doc.ComputeStatistics(2)
  $doc.Close($false)
} finally {
  $word.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
