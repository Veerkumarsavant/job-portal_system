/**
 * ProConnect Global Error Handler
 *
 * Handles:
 * - JWT errors
 * - MongoDB errors
 * - Mongoose validation errors
 * - Invalid JSON
 * - Duplicate records
 * - Express errors
 */

const errorHandler = (err, req, res, next) => {

    // Prevent duplicate response
    if (res.headersSent) {
        return next(err);
    }

    // Log errors
    if (process.env.NODE_ENV === "development") {
        console.error("❌ ERROR:", err);
    } else {
        console.error(
            "❌ ERROR:",
            err.message,
            "Route:",
            req.originalUrl
        );
    }

    let statusCode = Number(err.statusCode || err.status) || 500;

    let message = err.message || "Internal Server Error";

    // JWT errors
    if (err.name === "JsonWebTokenError") {

        statusCode = 401;
        message = "Invalid token";
    }

    if (err.name === "TokenExpiredError") {

        statusCode = 401;
        message = "Token expired";
    }

    // MongoDB invalid ID
    if (err.name === "CastError") {

        statusCode = 400;
        message = "Invalid ID format";
    }

    // Duplicate MongoDB record
    if (err.code === 11000) {

        statusCode = 409;

        const field = Object.keys(
            err.keyPattern || {}
        )[0];

        message = field
            ? `${field} already exists`
            : "Duplicate record already exists";
    }

    // Mongoose validation
    if (err.name === "ValidationError") {

        statusCode = 400;

        message = Object.values(err.errors)
            .map(error => error.message)
            .join(", ");
    }

    // Invalid JSON request
    if (
        err instanceof SyntaxError &&
        err.status === 400 &&
        "body" in err
    ) {

        statusCode = 400;
        message = "Invalid JSON request body";
    }

    // Payload too large
    if (
        err.type === "entity.too.large" ||
        err.status === 413
    ) {

        statusCode = 413;
        message = "Request payload is too large";
    }

    // CORS errors
    if (
        err.message === "Origin not allowed by CORS" ||
        err.message === "Not allowed by CORS"
    ) {

        statusCode = 403;
        message = "Cross-origin request not allowed";
    }

    // Normalize status
    if (
        !Number.isInteger(statusCode) ||
        statusCode < 400 ||
        statusCode > 599
    ) {
        statusCode = 500;
    }

    // Hide internal errors in production
    if (statusCode >= 500) {

        message =
            process.env.NODE_ENV === "production"
                ? "Internal Server Error"
                : message;
    }

    // Final response
    res.status(statusCode).json({

        success: false,

        message,

        ...(process.env.NODE_ENV === "development" && {
            stack: err.stack
        })

    });

};

module.exports = errorHandler;