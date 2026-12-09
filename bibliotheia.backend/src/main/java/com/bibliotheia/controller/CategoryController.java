package com.bibliotheia.controller;

import com.bibliotheia.model.Category;
import com.bibliotheia.service.CategoryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** API endpoint #8: GET /api/categories. Receives the request, asks the Service, returns JSON. */
@RestController
@RequestMapping("/api/categories")
public class CategoryController {
    private final CategoryService service;

    public CategoryController(CategoryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Category> list() {
        return service.getAll();
    }
}
