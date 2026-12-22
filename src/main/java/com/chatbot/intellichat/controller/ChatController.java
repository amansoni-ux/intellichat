package com.chatbot.intellichat.controller;

import com.chatbot.intellichat.service.ChatService;
import com.chatbot.intellichat.service.FileService;
import com.chatbot.intellichat.service.FileService.ProcessedFile;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ChatService chatService;
    private final FileService fileService;

    public ChatController(
            ChatService chatService,
            FileService fileService) {

        this.chatService = chatService;
        this.fileService = fileService;
    }

    // Normal text chat
    @PostMapping
    public ChatResponse sendMessage(
            @RequestBody ChatRequest request) {

        if (request.message() == null ||
                request.message().isBlank()) {
            throw new IllegalArgumentException(
                    "Message cannot be empty"
            );
        }

        if (request.conversationId() == null ||
                request.conversationId().isBlank()) {
            throw new IllegalArgumentException(
                    "Conversation ID cannot be empty"
            );
        }

        String reply = chatService.getAIResponse(
                request.message(),
                request.conversationId()
        );

        return new ChatResponse(reply);
    }

    // Chat with uploaded files
    @PostMapping(
            value = "/upload",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ChatResponse sendMessageWithFiles(
            @RequestParam(required = false) String message,
            @RequestParam String conversationId,
            @RequestParam("files") List<MultipartFile> files)
            throws IOException {

        if (conversationId == null ||
                conversationId.isBlank()) {
            throw new IllegalArgumentException(
                    "Conversation ID cannot be empty"
            );
        }

        if ((message == null || message.isBlank()) &&
                (files == null || files.isEmpty())) {
            throw new IllegalArgumentException(
                    "Please enter a message or upload a file."
            );
        }

        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException(
                    "Please select at least one file."
            );
        }

        if (files.size() > 5) {
            throw new IllegalArgumentException(
                    "You can upload a maximum of 5 files at once."
            );
        }

        List<ProcessedFile> processedFiles = new ArrayList<>();

        for (MultipartFile file : files) {
            processedFiles.add(fileService.processFile(file));
        }

        String reply = chatService.getAIResponse(
                message == null ? "" : message,
                conversationId,
                processedFiles
        );

        return new ChatResponse(reply);
    }

    public record ChatRequest(
            String message,
            String conversationId
    ) {}

    public record ChatResponse(String reply) {}
}