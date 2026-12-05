package com.agentra.backend.rag.service;

import com.agentra.backend.rag.dto.ExtractedPage;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

@Service
public class DocumentTextExtractorService {

    private final int maxPdfPages;

    public DocumentTextExtractorService(
            @Value("${agentra.rag.max-pdf-pages:500}") int maxPdfPages
    ) {
        this.maxPdfPages = maxPdfPages;
    }

    public List<ExtractedPage> extract(byte[] fileBytes, String fileType) {
        if (fileBytes == null || fileBytes.length == 0) {
            throw new IllegalArgumentException("Document file is empty.");
        }

        if ("PDF".equalsIgnoreCase(fileType)) {
            return extractPdf(fileBytes);
        }

        String rawText = new String(fileBytes, StandardCharsets.UTF_8);
        String cleaned = normalizeText(rawText);
        if (cleaned.isBlank()) {
            throw new IllegalArgumentException("Document contains no extractable text.");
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