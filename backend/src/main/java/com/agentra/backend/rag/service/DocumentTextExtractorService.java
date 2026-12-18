package com.agentra.backend.rag.service;

import com.agentra.backend.mcp.service.McpUrlValidator;
import com.agentra.backend.rag.dto.ExtractedPage;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.jsoup.Jsoup;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class DocumentTextExtractorService {

    private static final int URL_FETCH_TIMEOUT_MS = 15_000;
    private static final int URL_MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB

    private final int maxPdfPages;
    private final McpUrlValidator urlValidator;

    public DocumentTextExtractorService(
            @Value("${agentra.rag.max-pdf-pages:500}") int maxPdfPages,
            McpUrlValidator urlValidator
    ) {
        this.maxPdfPages = maxPdfPages;
        this.urlValidator = urlValidator;
    }

    public List<ExtractedPage> extract(byte[] fileBytes, String fileType) {
        if (fileBytes == null || fileBytes.length == 0) {
            throw new IllegalArgumentException("Document file is empty.");
        }

        if ("PDF".equalsIgnoreCase(fileType)) {
            return extractPdf(fileBytes);
        }
        if ("DOCX".equalsIgnoreCase(fileType)) {
            return extractDocx(fileBytes);
        }
        if ("CSV".equalsIgnoreCase(fileType)) {
            return extractCsv(fileBytes);
        }

        String rawText = new String(fileBytes, StandardCharsets.UTF_8);
        String cleaned = normalizeText(rawText);
        if (cleaned.isBlank()) {
            throw new IllegalArgumentException("Document contains no extractable text.");
        }

        return List.of(new ExtractedPage(1, cleaned));
    }

    public List<ExtractedPage> extractFromUrl(String rawUrl) {
        String safeUrl = urlValidator.validateWebUrl(rawUrl);
        try {
            org.jsoup.nodes.Document htmlDoc = Jsoup.connect(safeUrl)
                    .userAgent("AgentraBot/1.0 (+https://agentra.ai)")
                    .timeout(URL_FETCH_TIMEOUT_MS)
                    .maxBodySize(URL_MAX_BODY_BYTES)
                    .followRedirects(true)
                    .get();

            htmlDoc.select("script, style, nav, footer, header, aside, noscript, iframe, svg").remove();

            StringBuilder sb = new StringBuilder();
            String title = htmlDoc.title();
            if (title != null && !title.isBlank()) {
                sb.append(title.trim()).append("\n\n");
            }
            String bodyText = htmlDoc.body() != null ? htmlDoc.body().text() : htmlDoc.text();
            sb.append(bodyText);

            String cleaned = normalizeText(sb.toString());
            if (cleaned.isBlank()) {
                throw new IllegalArgumentException("Web page contained no extractable text.");
            }
            return List.of(new ExtractedPage(1, cleaned));
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new IllegalArgumentException("Failed to fetch or parse URL: " + ex.getMessage(), ex);
        }
    }

    private List<ExtractedPage> extractDocx(byte[] docxBytes) {
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(docxBytes))) {
            StringBuilder sb = new StringBuilder();

            for (XWPFParagraph paragraph : doc.getParagraphs()) {
                String text = paragraph.getText();
                if (text != null && !text.isBlank()) {
                    sb.append(text.trim()).append('\n');
                }
            }

            for (XWPFTable table : doc.getTables()) {
                for (XWPFTableRow row : table.getRows()) {
                    String rowText = row.getTableCells().stream()
                            .map(XWPFTableCell::getText)
                            .map(cell -> cell == null ? "" : cell.replaceAll("\\s+", " ").trim())
                            .collect(Collectors.joining(" | "));
                    if (!rowText.replace("|", "").isBlank()) {
                        sb.append(rowText).append('\n');
                    }
                }
                sb.append('\n');
            }

            String cleaned = normalizeText(sb.toString());
            if (cleaned.isBlank()) {
                throw new IllegalArgumentException("DOCX document contains no extractable text.");
            }
            return List.of(new ExtractedPage(1, cleaned));
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Corrupted or unreadable DOCX file: " + ex.getMessage(), ex);
        }
    }

    private List<ExtractedPage> extractCsv(byte[] csvBytes) {
        String raw = new String(csvBytes, StandardCharsets.UTF_8);
        String[] lines = raw.replace("\r\n", "\n").replace('\r', '\n').split("\n");
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            String trimmed = line.trim();
            if (!trimmed.isEmpty()) {
                sb.append(trimmed).append('\n');
            }
        }
        String cleaned = normalizeText(sb.toString());
        if (cleaned.isBlank()) {
            throw new IllegalArgumentException("CSV file contains no extractable rows.");
        }
        return List.of(new ExtractedPage(1, cleaned));
    }

    private List<ExtractedPage> extractPdf(byte[] pdfBytes) {
        try (PDDocument document = Loader.loadPDF(pdfBytes)) {
            int totalPages = document.getNumberOfPages();
            if (totalPages == 0) {
                throw new IllegalArgumentException("PDF has zero pages.");
            }
            if (totalPages > maxPdfPages) {
                throw new IllegalArgumentException(
                        "PDF exceeds maximum supported page count of " + maxPdfPages + " pages."
                );
            }

            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);

            List<ExtractedPage> pages = new ArrayList<>();
            for (int page = 1; page <= totalPages; page++) {
                stripper.setStartPage(page);
                stripper.setEndPage(page);

                String cleaned = normalizeText(stripper.getText(document));
                if (!cleaned.isBlank()) {
                    pages.add(new ExtractedPage(page, cleaned));
                }
            }

            if (pages.isEmpty()) {
                throw new IllegalArgumentException(
                        "PDF contains no extractable text (it may be scanned images; OCR is not yet enabled)."
                );
            }

            return pages;
        } catch (InvalidPasswordException ex) {
            throw new IllegalArgumentException("PDF is password-protected and cannot be processed.", ex);
        } catch (IOException ex) {
            throw new IllegalArgumentException("Corrupted or unreadable PDF file: " + ex.getMessage(), ex);
        }
    }

    private String normalizeText(String text) {
        if (text == null) {
            return "";
        }
        return text
                .replace("\u0000", "")
                .replace("\r\n", "\n")
                .replace('\r', '\n')
                .replaceAll("[ \\t]+", " ")
                .replaceAll("\\n{3,}", "\n\n")
                .trim();
    }
}