package com.bibliotheia.service;

import com.bibliotheia.model.Category;
import com.bibliotheia.repository.CategoryRepository;
import org.springframework.stereotype.Service;

import java.util.List;

/** Business rules go here. For now categories only need a plain list. */
@Service
public class CategoryService {
    private final CategoryRepository repository;

    public CategoryService(CategoryRepository repository) {
        this.repository = repository;
    }

    public List<Category> getAll() {
        return repository.findAll();
    }
}
