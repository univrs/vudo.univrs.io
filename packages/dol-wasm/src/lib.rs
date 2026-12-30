//! DOL-WASM: WebAssembly bindings for the DOL language compiler
//!
//! This crate provides thin WASM bindings over the `metadol` compiler crate,
//! ensuring a single source of truth for DOL parsing and validation.
//!
//! # Architecture
//!
//! ```text
//! Browser → dol-wasm (WASM bindings) → metadol (core compiler)
//! ```
//!
//! This eliminates version drift by using metadol directly instead of
//! maintaining a separate parser implementation.

use metadol::{
    ast::{Declaration, DolFile, Statement, Visibility},
    parse_and_validate, parse_file, parse_file_all,
    wasm::WasmCompiler,
    ParseError,
};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

/// Initialize panic hook for better error messages in browser console
#[wasm_bindgen(start)]
pub fn init() {
    #[cfg(feature = "console_error_panic_hook")]
    console_error_panic_hook::set_once();
}

/// Compilation result returned to JavaScript
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompileResult {
    /// Whether compilation was successful
    pub success: bool,
    /// Parsed AST (serialized declarations)
    pub ast: Vec<AstNode>,
    /// Any errors encountered
    pub errors: Vec<CompileError>,
    /// Any warnings
    pub warnings: Vec<String>,
    /// Metadata about the compilation
    pub metadata: CompileMetadata,
}

/// Simplified AST node for browser consumption
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum AstNode {
    /// A gene declaration
    Gene {
        name: String,
        visibility: String,
        extends: Option<String>,
        statements: Vec<StatementNode>,
        exegesis: String,
        line: usize,
    },
    /// A trait declaration
    Trait {
        name: String,
        visibility: String,
        statements: Vec<StatementNode>,
        exegesis: String,
        line: usize,
    },
    /// A constraint declaration
    Constraint {
        name: String,
        visibility: String,
        statements: Vec<StatementNode>,
        exegesis: String,
        line: usize,
    },
    /// A system declaration
    System {
        name: String,
        visibility: String,
        version: String,
        requirements: Vec<RequirementNode>,
        statements: Vec<StatementNode>,
        exegesis: String,
        line: usize,
    },
    /// An evolution declaration
    Evolution {
        name: String,
        version: String,
        parent_version: String,
        additions: Vec<StatementNode>,
        deprecations: Vec<StatementNode>,
        removals: Vec<String>,
        rationale: Option<String>,
        exegesis: String,
        line: usize,
    },
    /// A function declaration
    Function {
        name: String,
        visibility: String,
        purity: String,
        params: Vec<ParamNode>,
        return_type: Option<String>,
        line: usize,
    },
    /// A constant declaration
    Const {
        name: String,
        visibility: String,
        const_type: Option<String>,
        line: usize,
    },
    /// A role: who may act (RFC 0007 §4)
    Role {
        name: String,
        param: String,
        exegesis: String,
        line: usize,
    },
    /// An action: an entry point norms govern (RFC 0007 §4)
    Action {
        name: String,
        params: Vec<ParamNode>,
        line: usize,
    },
    /// A norm: permit, prohibit or oblige a role to take an action (RFC 0008 §4)
    Norm {
        name: String,
        modality: String,
        role: String,
        action: String,
        overrides: Vec<String>,
        exegesis: String,
        line: usize,
    },
}

/// Statement node for browser consumption
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum StatementNode {
    /// Property possession: subject has property
    Has { subject: String, property: String },
    /// Typed field declaration: has field: Type
    HasField {
        name: String,
        field_type: String,
        default_value: Option<String>,
    },
    /// State or behavior: subject is state
    Is { subject: String, state: String },
    /// Origin relationship: subject derives from origin
    DerivesFrom { subject: String, origin: String },
    /// Dependency: subject requires requirement
    Requires {
        subject: String,
        requirement: String,
    },
    /// Composition: uses reference
    Uses { reference: String },
    /// Event production: action emits event
    Emits { action: String, event: String },
    /// Equivalence constraint: subject matches target
    Matches { subject: String, target: String },
    /// Negative constraint: subject never action
    Never { subject: String, action: String },
    /// Quantified statement: each/all subject predicate
    Quantified { quantifier: String, phrase: String },
    /// Nested function
    Function { name: String },
    /// Other statement types
    Other { description: String },
}

/// Requirement node for system dependencies
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RequirementNode {
    pub name: String,
    pub constraint: String,
    pub version: String,
}

/// Function parameter node
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParamNode {
    pub name: String,
    pub param_type: String,
}

/// Compilation error information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompileError {
    pub message: String,
    pub line: usize,
    pub column: usize,
    pub error_type: String,
}

/// Metadata about the compilation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompileMetadata {
    pub version: String,
    pub gene_count: usize,
    pub trait_count: usize,
    pub constraint_count: usize,
    pub system_count: usize,
    pub function_count: usize,
    pub source_lines: usize,
}

/// Convert visibility to string
fn visibility_to_string(vis: &Visibility) -> String {
    match vis {
        Visibility::Private => "private".to_string(),
        Visibility::Public => "pub".to_string(),
        Visibility::PubSpirit => "pub(spirit)".to_string(),
        Visibility::PubParent => "pub(parent)".to_string(),
    }
}

/// Convert metadol Statement to browser-friendly StatementNode
fn convert_statement(stmt: &Statement) -> StatementNode {
    match stmt {
        Statement::HasField(field) => StatementNode::HasField {
            name: field.name.clone(),
            field_type: format!("{:?}", field.type_),
            default_value: field.default.as_ref().map(|v| format!("{:?}", v)),
        },
        Statement::Uses { reference, .. } => StatementNode::Uses {
            reference: reference.clone(),
        },
        Statement::Function(func) => StatementNode::Function {
            name: func.name.clone(),
        },
    }
}

/// Convert metadol Declaration to browser-friendly AstNode
fn convert_declaration(decl: &Declaration) -> AstNode {
    match decl {
        Declaration::Gene(gene) => AstNode::Gene {
            name: gene.name.clone(),
            visibility: visibility_to_string(&gene.visibility),
            extends: gene.extends.clone(),
            statements: gene.statements.iter().map(convert_statement).collect(),
            exegesis: gene.exegesis.clone(),
            line: gene.span.line,
        },
        Declaration::Trait(trait_decl) => AstNode::Trait {
            name: trait_decl.name.clone(),
            visibility: visibility_to_string(&trait_decl.visibility),
            statements: trait_decl
                .statements
                .iter()
                .map(convert_statement)
                .collect(),
            exegesis: trait_decl.exegesis.clone(),
            line: trait_decl.span.line,
        },
        Declaration::Constraint(constraint) => AstNode::Constraint {
            name: constraint.name.clone(),
            visibility: visibility_to_string(&constraint.visibility),
            // Since dol 0.9 a rule holds only `holds { }` checks, no statements.
            statements: Vec::new(),
            exegesis: constraint.exegesis.clone(),
            line: constraint.span.line,
        },
        Declaration::System(system) => AstNode::System {
            name: system.name.clone(),
            visibility: visibility_to_string(&system.visibility),
            version: system.version.clone(),
            requirements: system
                .requirements
                .iter()
                .map(|r| RequirementNode {
                    name: r.name.clone(),
                    constraint: r.constraint.clone(),
                    version: r.version.clone(),
                })
                .collect(),
            statements: system.statements.iter().map(convert_statement).collect(),
            exegesis: system.exegesis.clone(),
            line: system.span.line,
        },
        Declaration::Evolution(evolution) => AstNode::Evolution {
            name: evolution.name.clone(),
            version: evolution.version.clone(),
            parent_version: evolution.parent_version.clone(),
            additions: evolution.additions.iter().map(convert_statement).collect(),
            deprecations: evolution
                .deprecations
                .iter()
                .map(convert_statement)
                .collect(),
            removals: evolution.removals.clone(),
            rationale: evolution.rationale.clone(),
            exegesis: evolution.exegesis.clone(),
            line: evolution.span.line,
        },
        Declaration::Function(func) => AstNode::Function {
            name: func.name.clone(),
            visibility: visibility_to_string(&func.visibility),
            purity: match func.purity {
                metadol::ast::Purity::Pure => "pure".to_string(),
                metadol::ast::Purity::Sex => "sex".to_string(),
            },
            params: func
                .params
                .iter()
                .map(|p| ParamNode {
                    name: p.name.clone(),
                    param_type: format!("{:?}", p.type_ann),
                })
                .collect(),
            return_type: func.return_type.as_ref().map(|t| format!("{:?}", t)),
            line: func.span.line,
        },
        Declaration::Const(const_decl) => AstNode::Const {
            name: const_decl.name.clone(),
            visibility: visibility_to_string(&const_decl.visibility),
            const_type: const_decl.type_ann.as_ref().map(|t| format!("{:?}", t)),
            line: const_decl.span.line,
        },
        Declaration::SexVar(var) => AstNode::Const {
            name: var.name.clone(),
            visibility: "private".to_string(),
            const_type: var.type_ann.as_ref().map(|t| format!("{:?}", t)),
            line: var.span.line,
        },
        Declaration::Role(role) => AstNode::Role {
            name: role.name.clone(),
            param: role.param.clone(),
            exegesis: role.exegesis.clone(),
            line: role.span.line,
        },
        Declaration::Action(func) => AstNode::Action {
            name: func.name.clone(),
            params: func
                .params
                .iter()
                .map(|p| ParamNode {
                    name: p.name.clone(),
                    param_type: format!("{:?}", p.type_ann),
                })
                .collect(),
            line: func.span.line,
        },
        Declaration::Norm(norm) => {
            let spirit = "spirit".to_string();
            let (modality, role, action) = match &norm.clause {
                metadol::ast::NormClause::Deontic {
                    modality,
                    role,
                    action,
                    ..
                } => (
                    match modality {
                        metadol::ast::Modality::Permit => "permit",
                        metadol::ast::Modality::Prohibit => "prohibit",
                    },
                    role,
                    action.action.clone(),
                ),
                metadol::ast::NormClause::Oblige { role, required, .. } => {
                    ("oblige", role, required.action.clone())
                }
                // `permit spirit to use <family>, …`: the host capability manifest.
                metadol::ast::NormClause::Host { families, .. } => {
                    ("permit", &spirit, format!("use {}", families.join(", ")))
                }
            };
            AstNode::Norm {
                name: norm.name.clone(),
                modality: modality.to_string(),
                role: role.clone(),
                action,
                overrides: norm.overrides.clone(),
                exegesis: norm.exegesis.clone(),
                line: norm.span.line,
            }
        }
    }
}

/// Convert ParseError to CompileError
fn convert_parse_error(err: &ParseError) -> CompileError {
    let span = err.span();
    CompileError {
        message: err.to_string(),
        line: span.line,
        column: span.column,
        error_type: "ParseError".to_string(),
    }
}

/// Compile DOL source code to an AST
///
/// This is the main entry point for the WASM module.
/// It parses the DOL source using metadol and returns a compilation result.
#[wasm_bindgen]
pub fn compile_dol(source: &str) -> Result<JsValue, JsValue> {
    let source_lines = source.lines().count();

    // Parse all declarations from the source
    match parse_file_all(source) {
        Ok(declarations) => {
            // Convert to browser-friendly format
            let ast: Vec<AstNode> = declarations.iter().map(convert_declaration).collect();

            // Count declaration types
            let mut gene_count = 0;
            let mut trait_count = 0;
            let mut constraint_count = 0;
            let mut system_count = 0;
            let mut function_count = 0;

            for node in &ast {
                match node {
                    AstNode::Gene { .. } => gene_count += 1,
                    AstNode::Trait { .. } => trait_count += 1,
                    AstNode::Constraint { .. } => constraint_count += 1,
                    AstNode::System { .. } => system_count += 1,
                    AstNode::Function { .. } | AstNode::Const { .. } | AstNode::Action { .. } => {
                        function_count += 1
                    }
                    AstNode::Evolution { .. } | AstNode::Role { .. } | AstNode::Norm { .. } => {}
                }
            }

            let result = CompileResult {
                success: true,
                ast,
                errors: vec![],
                warnings: vec![],
                metadata: CompileMetadata {
                    version: env!("DOL_VERSION").to_string(),
                    gene_count,
                    trait_count,
                    constraint_count,
                    system_count,
                    function_count,
                    source_lines,
                },
            };

            serde_wasm_bindgen::to_value(&result)
                .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
        }
        Err(err) => {
            let result = CompileResult {
                success: false,
                ast: vec![],
                errors: vec![convert_parse_error(&err)],
                warnings: vec![],
                metadata: CompileMetadata {
                    version: env!("DOL_VERSION").to_string(),
                    gene_count: 0,
                    trait_count: 0,
                    constraint_count: 0,
                    system_count: 0,
                    function_count: 0,
                    source_lines,
                },
            };

            serde_wasm_bindgen::to_value(&result)
                .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
        }
    }
}

/// Parse and validate DOL source code
///
/// Returns both the AST and validation results (warnings for empty exegesis, etc.)
#[wasm_bindgen]
pub fn compile_and_validate(source: &str) -> Result<JsValue, JsValue> {
    let source_lines = source.lines().count();

    match parse_and_validate(source) {
        Ok((decl, validation)) => {
            let ast = vec![convert_declaration(&decl)];

            // Convert validation warnings to strings
            let warnings: Vec<String> = validation.warnings.iter().map(|w| w.to_string()).collect();

            let result = CompileResult {
                success: validation.is_valid(),
                ast,
                errors: vec![],
                warnings,
                metadata: CompileMetadata {
                    version: env!("DOL_VERSION").to_string(),
                    gene_count: if matches!(decl, Declaration::Gene(_)) {
                        1
                    } else {
                        0
                    },
                    trait_count: if matches!(decl, Declaration::Trait(_)) {
                        1
                    } else {
                        0
                    },
                    constraint_count: if matches!(decl, Declaration::Constraint(_)) {
                        1
                    } else {
                        0
                    },
                    system_count: if matches!(decl, Declaration::System(_)) {
                        1
                    } else {
                        0
                    },
                    function_count: if matches!(decl, Declaration::Function(_)) {
                        1
                    } else {
                        0
                    },
                    source_lines,
                },
            };

            serde_wasm_bindgen::to_value(&result)
                .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
        }
        Err(err) => {
            let result = CompileResult {
                success: false,
                ast: vec![],
                errors: vec![convert_parse_error(&err)],
                warnings: vec![],
                metadata: CompileMetadata {
                    version: env!("DOL_VERSION").to_string(),
                    gene_count: 0,
                    trait_count: 0,
                    constraint_count: 0,
                    system_count: 0,
                    function_count: 0,
                    source_lines,
                },
            };

            serde_wasm_bindgen::to_value(&result)
                .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
        }
    }
}

/// Get the version of these bindings (the `dol-wasm` crate).
///
/// For the version of the DOL compiler itself use [`dol_version`].
#[wasm_bindgen]
pub fn get_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Get the version of the DOL compiler (the `dol` crate, lib `metadol`)
/// compiled into this module (the `dol` version in Cargo.lock).
#[wasm_bindgen]
pub fn dol_version() -> String {
    env!("DOL_VERSION").to_string()
}

/// Result of parsing a `Spirit.dol` package manifest
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManifestResult {
    /// Whether the manifest parsed
    pub success: bool,
    /// Spirit name (on success)
    pub name: Option<String>,
    /// Spirit version (on success)
    pub version: Option<String>,
    /// Spirit docs (on success)
    pub docs: Option<String>,
    /// Parse error (on failure)
    pub error: Option<CompileError>,
}

/// Parse a `Spirit.dol` package manifest with metadol's manifest parser
/// (the format `dol-build` reads).
#[wasm_bindgen]
pub fn parse_spirit_manifest(source: &str) -> Result<JsValue, JsValue> {
    let result = match metadol::manifest::parse_spirit_manifest(source) {
        Ok(m) => ManifestResult {
            success: true,
            name: Some(m.name),
            version: Some(m.version.to_string()),
            docs: m.docs,
            error: None,
        },
        Err(err) => ManifestResult {
            success: false,
            name: None,
            version: None,
            docs: None,
            error: Some(convert_parse_error(&err)),
        },
    };
    serde_wasm_bindgen::to_value(&result)
        .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
}

/// Validate DOL source without full compilation
/// Returns true if the source is syntactically valid
#[wasm_bindgen]
pub fn validate_dol(source: &str) -> bool {
    parse_file(source).is_ok()
}

/// Format DOL source code (stub for future implementation)
#[wasm_bindgen]
pub fn format_dol(source: &str) -> String {
    // TODO: Implement proper formatting using metadol
    source.to_string()
}

/// Result from compile_to_wasm containing bytecode or error
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WasmBytecodeResult {
    /// Whether compilation was successful
    pub success: bool,
    /// WASM bytecode (only present on success)
    pub bytecode: Option<Vec<u8>>,
    /// Error message (only present on failure)
    pub error: Option<String>,
    /// Size of generated bytecode in bytes
    pub bytecode_size: usize,
}

/// Compile DOL source code to WebAssembly bytecode
///
/// This function parses DOL source, then uses the WasmCompiler to emit
/// actual WASM bytecode that can be instantiated via the browser's WebAssembly API.
///
/// # Example (JavaScript)
///
/// ```javascript
/// const result = compile_to_wasm(dolSource);
/// if (result.success) {
///     const wasmModule = await WebAssembly.compile(result.bytecode);
///     const instance = await WebAssembly.instantiate(wasmModule);
///     // Call exported functions...
/// }
/// ```
#[wasm_bindgen]
pub fn compile_to_wasm(source: &str) -> Result<JsValue, JsValue> {
    // Parse the DOL source
    match parse_file_all(source) {
        Ok(declarations) => {
            if declarations.is_empty() {
                let result = WasmBytecodeResult {
                    success: false,
                    bytecode: None,
                    error: Some("No declarations found in source".to_string()),
                    bytecode_size: 0,
                };
                return serde_wasm_bindgen::to_value(&result)
                    .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)));
            }

            // Filter to only function declarations (WASM compiler only supports functions)
            let has_functions = declarations
                .iter()
                .any(|d| matches!(d, Declaration::Function(_)));

            if !has_functions {
                let result = WasmBytecodeResult {
                    success: false,
                    bytecode: None,
                    error: Some("No function declarations found. WASM compilation requires at least one 'fun' declaration.".to_string()),
                    bytecode_size: 0,
                };
                return serde_wasm_bindgen::to_value(&result)
                    .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)));
            }

            // Create a DolFile from the declarations to support multiple functions
            let dol_file = DolFile {
                module: None,
                uses: Vec::new(),
                declarations: declarations.clone(),
            };

            // Create WASM compiler with optimization enabled
            let mut compiler = WasmCompiler::new().with_optimization(true);

            // Compile ALL functions into a single WASM module
            match compiler.compile_file(&dol_file) {
                Ok(bytecode) => {
                    let bytecode_size = bytecode.len();
                    let result = WasmBytecodeResult {
                        success: true,
                        bytecode: Some(bytecode),
                        error: None,
                        bytecode_size,
                    };
                    serde_wasm_bindgen::to_value(&result)
                        .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
                }
                Err(err) => {
                    let result = WasmBytecodeResult {
                        success: false,
                        bytecode: None,
                        error: Some(format!("WASM compilation error: {}", err)),
                        bytecode_size: 0,
                    };
                    serde_wasm_bindgen::to_value(&result)
                        .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
                }
            }
        }
        Err(err) => {
            let result = WasmBytecodeResult {
                success: false,
                bytecode: None,
                error: Some(format!("Parse error: {}", err)),
                bytecode_size: 0,
            };
            serde_wasm_bindgen::to_value(&result)
                .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
        }
    }
}

/// Compile DOL source to WASM bytecode and return as Uint8Array
///
/// This is a convenience function that returns the raw bytecode directly
/// as a JavaScript Uint8Array, suitable for immediate use with WebAssembly.instantiate().
///
/// # Example (JavaScript)
///
/// ```javascript
/// try {
///     const wasmBytes = compile_to_wasm_bytes(dolSource);
///     const wasmModule = await WebAssembly.instantiate(wasmBytes);
/// } catch (err) {
///     console.error("Compilation failed:", err);
/// }
/// ```
#[wasm_bindgen]
pub fn compile_to_wasm_bytes(source: &str) -> Result<Vec<u8>, JsValue> {
    // Parse the DOL source
    let declarations = parse_file_all(source)
        .map_err(|err| JsValue::from_str(&format!("Parse error: {}", err)))?;

    if declarations.is_empty() {
        return Err(JsValue::from_str("No declarations found in source"));
    }

    // Create a DolFile from the declarations to support multiple functions
    let dol_file = DolFile {
        module: None,
        uses: Vec::new(),
        declarations,
    };

    // Create WASM compiler with optimization enabled
    let mut compiler = WasmCompiler::new().with_optimization(true);

    // Compile ALL functions into a single WASM module
    compiler
        .compile_file(&dol_file)
        .map_err(|err| JsValue::from_str(&format!("WASM compilation error: {}", err)))
}

/// Result of compiling a DOL world with [`compile_world`].
#[derive(Serialize)]
pub struct WorldCompileResult {
    pub success: bool,
    /// The module, as `dol compile` writes it.
    pub bytecode: Option<Vec<u8>>,
    pub error: Option<String>,
    /// The compiler's warnings (`dol compile` prints them).
    pub warnings: Vec<String>,
    /// Functions compiled by the old AST emitter; `dol compile
    /// --deny-fallback` refuses a module with any.
    pub fallbacks: Vec<String>,
}

/// Compile a DOL world the way `dol compile` does (no `-O`), resolving its
/// `use` declarations (ADR-015) from `modules`: a JS object of library
/// sources keyed by path (`ui/text.dol`), such as `public/wasm/dol-lib.json`
/// `files`, which build.sh takes from `worlds/lib` at the pinned dol rev.
/// `name` is the file name errors are reported against.
#[wasm_bindgen]
pub fn compile_world(name: &str, source: &str, modules: JsValue) -> Result<JsValue, JsValue> {
    let modules: std::collections::HashMap<String, String> =
        serde_wasm_bindgen::from_value(modules)
            .map_err(|e| JsValue::from_str(&format!("modules: {e}")))?;
    let result = match metadol::wasm::modules::resolve_source(name, source, &modules) {
        Err(e) => WorldCompileResult {
            success: false,
            bytecode: None,
            error: Some(e.message),
            warnings: Vec::new(),
            fallbacks: Vec::new(),
        },
        Ok(file) => {
            let mut compiler = WasmCompiler::new();
            let out = compiler.compile_file(&file);
            let warnings = compiler.warnings().to_vec();
            let fallbacks = compiler
                .ast_fallbacks()
                .iter()
                .map(|(name, reason)| format!("{name}: {reason}"))
                .collect();
            match out {
                Ok(bytes) => WorldCompileResult {
                    success: true,
                    bytecode: Some(bytes),
                    error: None,
                    warnings,
                    fallbacks,
                },
                Err(e) => WorldCompileResult {
                    success: false,
                    bytecode: None,
                    error: Some(e.message),
                    warnings,
                    fallbacks,
                },
            }
        }
    };
    serde_wasm_bindgen::to_value(&result)
        .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_simple_gene() {
        let source = r#"
gen Counter {
    counter has value
}

docs {
    A simple counter gene.
}
        "#;
        assert!(validate_dol(source));
    }

    #[test]
    fn test_validate_system_syntax() {
        let source = r#"
system Counter @ 0.1.0 {
    requires base >= 0.0.1
    all counters is tracked
}

docs {
    A counter system.
}
        "#;
        assert!(validate_dol(source));
    }

    #[test]
    fn test_invalid_syntax() {
        let source = r#"
gen Unclosed {
    has value
        "#;
        assert!(!validate_dol(source));
    }

    #[test]
    fn test_version() {
        let version = get_version();
        assert!(!version.is_empty());
    }

    /// The reported DOL version is the exact version pinned in Cargo.toml.
    #[test]
    fn dol_version_matches_cargo_toml_pin() {
        let manifest = include_str!("../Cargo.toml");
        let pin = format!("dol = {{ version = \"={}\"", dol_version());
        assert!(manifest.contains(&pin), "Cargo.toml does not pin {pin}");
    }
}
