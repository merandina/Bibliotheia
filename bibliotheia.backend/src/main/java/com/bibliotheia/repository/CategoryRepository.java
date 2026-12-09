package com.bibliotheia.repository;

import com.bibliotheia.model.Category;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;

/** The only class that talks to the Categories table (SQL lives here). */
@Repository
public class CategoryRepository {
    private final JdbcTemplate jdbc;

    public CategoryRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Category> findAll() {
        return jdbc.query(
            "SELECT id, name FROM Categories ORDER BY name",
            (rs, rowNum) -> new Category(rs.getInt("id"), rs.getString("name")));
    }
}
