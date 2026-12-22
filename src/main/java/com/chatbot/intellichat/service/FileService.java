package com.chatbot.intellichat.service;


import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Service
public class FileService {

    private static final long MAX_FILE_SIZE = 10 * 1024 * 1024;

    public ProcessedFile processFile(MultipartFile file)
            throws IOException {

        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Please select a file.");
        }

        if (file.getSize() > MAX_FILE_SIZE) {
            throw new IllegalArgumentException(
                    "File size must not exceed 10 MB."
            );
        }

        String originalName = file.getOriginalFilename();

        if (originalName == null || originalName.isBlank()) {
            throw new IllegalArgumentException("Invalid file name.");
        }

        // Extract extension
        String extension = originalName.substring(
                originalName.lastIndexOf(".") + 1
        ).toLowerCase(Locale.ROOT);

        byte[] bytes = file.getBytes();

        switch (extension) {

            case "pdf" -> {
                validatePdf(bytes);

                String text = extractPdfText(bytes);

                return new ProcessedFile(
                        originalName,
                        "application/pdf",
                        text,
                        null
                );
            }

            case "docx" -> {
                validateDocx(bytes);

                String text = extractDocxText(bytes);

                return new ProcessedFile(
                        originalName,
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                        text,
                        null
                );
            }

            case "txt" -> {
                String text = new String(
                        bytes,
                        StandardCharsets.UTF_8
                );

                return new ProcessedFile(
                        originalName,
                        "text/plain",
                        text,
                        null
                );
            }

            case "png" -> {
                validateImage(bytes, "png");

                return new ProcessedFile(
                        originalName,
                        "image/png",
                        null,
                        bytes
                );
            }

            case "jpg", "jpeg" -> {
                validateImage(bytes, "jpeg");

                return new ProcessedFile(
                        originalName,
                        "image/jpeg",
                        null,
                        bytes
                );
            }

            case "webp" -> {
                validateImage(bytes, "webp");

                return new ProcessedFile(
                        originalName,
                        "image/webp",
                        null,
                        bytes
                );
            }

            default -> throw new IllegalArgumentException(
                    "Unsupported file type. Upload PDF, DOCX, TXT, PNG, JPG or WEBP."
            );
        }
    }

    // PDF TEXT EXTRACTION
    private String extractPdfText(byte[] bytes)
            throws IOException {

        try (PDDocument document = Loader.loadPDF(bytes)) {

            PDFTextStripper stripper = new PDFTextStripper();

            return stripper.getText(document);
        }
    }

    // DOCX TEXT EXTRACTION
    private String extractDocxText(byte[] bytes)
            throws IOException {

        StringBuilder text = new StringBuilder();

        try (XWPFDocument document = new XWPFDocument(
                new ByteArrayInputStream(bytes))) {

            for (XWPFParagraph paragraph : document.getParagraphs()) {
                text.append(paragraph.getText()).append("\n");
            }

            for (XWPFTable table : document.getTables()) {

                for (XWPFTableRow row : table.getRows()) {

                    row.getTableCells().forEach(cell ->
                            text.append(cell.getText()).append(" | ")
                    );

                    text.append("\n");
                }
            }
        }

        return text.toString();
    }

    // BASIC FILE SIGNATURE VALIDATION
    private void validatePdf(byte[] bytes) {

        if (bytes.length < 5 ||
                !new String(bytes, 0, 5, StandardCharsets.US_ASCII)
                        .equals("%PDF-")) {

            throw new IllegalArgumentException("Invalid PDF file.");
        }
    }

    private void validateDocx(byte[] bytes) {

        if (bytes.length < 4 ||
                bytes[0] != 'P' ||
                bytes[1] != 'K' ||
                bytes[2] != 3 ||
                bytes[3] != 4) {

            throw new IllegalArgumentException("Invalid DOCX file.");
        }
    }

    private void validateImage(byte[] bytes, String type) {

        boolean valid = false;

        if (type.equals("png") && bytes.length >= 8) {
            byte[] signature = {
                    (byte) 0x89, 0x50, 0x4E, 0x47,
                    0x0D, 0x0A, 0x1A, 0x0A
            };

            valid = true;

            for (int i = 0; i < signature.length; i++) {
                if (bytes[i] != signature[i]) {
                    valid = false;
                    break;
                }
            }
        }

        if (type.equals("jpeg") && bytes.length >= 3) {
            valid = (bytes[0] & 0xFF) == 0xFF
                    && (bytes[1] & 0xFF) == 0xD8
                    && (bytes[2] & 0xFF) == 0xFF;
        }

        if (type.equals("webp") && bytes.length >= 12) {
            String riff = new String(
                    bytes, 0, 4, StandardCharsets.US_ASCII
            );

            String webp = new String(
                    bytes, 8, 4, StandardCharsets.US_ASCII
            );

            valid = riff.equals("RIFF") && webp.equals("WEBP");
        }

        if (!valid) {
            throw new IllegalArgumentException("Invalid image file.");
        }
    }

    // RESULT OBJECT
    public record ProcessedFile(
            String fileName,
            String contentType,
            String extractedText,
            byte[] imageData
    ) {}
}
