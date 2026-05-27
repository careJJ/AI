package main

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/ioutil"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const openRouterURL = "https://openrouter.ai/api/v1/chat/completions"
const openRouterModelsURL = "https://openrouter.ai/api/v1/models"

type server struct {
	port     int
	root     string
	dataRoot string
	proxyURL string
	client   *http.Client
}

type textRequest struct {
	Model           string   `json:"model"`
	Prompt          string   `json:"prompt"`
	Stage           string   `json:"stage"`
	ReferenceImages []string `json:"referenceImages"`
}

type imageRequest struct {
	TaskID          string   `json:"taskId"`
	Model           string   `json:"model"`
	Size            string   `json:"size"`
	Quality         string   `json:"quality"`
	Prompt          string   `json:"prompt"`
	ReferenceImages []string `json:"referenceImages"`
	ProductName     string   `json:"productName"`
	Country         string   `json:"country"`
	Category        string   `json:"category"`
	SceneTitle      string   `json:"sceneTitle"`
	Audience        string   `json:"audience"`
}

type cutoutRequest struct {
	Model           string   `json:"model"`
	Size            string   `json:"size"`
	Quality         string   `json:"quality"`
	ProductName     string   `json:"productName"`
	ReferenceImages []string `json:"referenceImages"`
}

type apiError struct {
	Error string `json:"error"`
	Code  string `json:"code,omitempty"`
}

type textResponse struct {
	Text  string `json:"text"`
	Model string `json:"model"`
	Stage string `json:"stage"`
}

type openRouterModel struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Modality      string `json:"modality,omitempty"`
	ContextLength int    `json:"contextLength,omitempty"`
}

type openRouterModelsResponse struct {
	Models []openRouterModel `json:"models"`
}

type imageResponse struct {
	Image string     `json:"image"`
	Task  *imageTask `json:"task,omitempty"`
}

type cutoutResponse struct {
	Image       string `json:"image"`
	ImageSrc    string `json:"imageSrc"`
	ImageFile   string `json:"imageFile,omitempty"`
	OperationID string `json:"operationId"`
}

type operationRecord struct {
	ID                   string      `json:"id"`
	Type                 string      `json:"type"`
	CreatedAt            string      `json:"createdAt"`
	Model                string      `json:"model"`
	ProductName          string      `json:"productName,omitempty"`
	Country              string      `json:"country,omitempty"`
	Category             string      `json:"category,omitempty"`
	SceneTitle           string      `json:"sceneTitle,omitempty"`
	Audience             string      `json:"audience,omitempty"`
	Stage                string      `json:"stage,omitempty"`
	Size                 string      `json:"size,omitempty"`
	Quality              string      `json:"quality,omitempty"`
	Prompt               string      `json:"prompt"`
	Status               string      `json:"status"`
	Error                string      `json:"error,omitempty"`
	ResponseText         string      `json:"responseText,omitempty"`
	Image                string      `json:"image,omitempty"`
	ImageFile            string      `json:"imageFile,omitempty"`
	ReferenceImageCount  int         `json:"referenceImageCount,omitempty"`
	ReferenceImageFiles  []string    `json:"referenceImageFiles,omitempty"`
	OpenRouterRequest    interface{} `json:"openRouterRequest,omitempty"`
	OpenRouterResponse   interface{} `json:"openRouterResponse,omitempty"`
	OpenRouterStatusCode int         `json:"openRouterStatusCode,omitempty"`
}

type imageTask struct {
	ID                  string   `json:"id"`
	Name                string   `json:"name"`
	ProductName         string   `json:"productName"`
	TaskTime            string   `json:"taskTime"`
	CreatedAt           string   `json:"createdAt"`
	Model               string   `json:"model"`
	Size                string   `json:"size"`
	Quality             string   `json:"quality"`
	Country             string   `json:"country,omitempty"`
	Category            string   `json:"category,omitempty"`
	SceneTitle          string   `json:"sceneTitle,omitempty"`
	Audience            string   `json:"audience,omitempty"`
	Prompt              string   `json:"prompt"`
	Image               string   `json:"image"`
	ImageFile           string   `json:"imageFile,omitempty"`
	ImageSrc            string   `json:"imageSrc"`
	ImageJSON           string   `json:"imageJson,omitempty"`
	JSONStatus          string   `json:"jsonStatus,omitempty"`
	JSONError           string   `json:"jsonError,omitempty"`
	EditInstruction     string   `json:"editInstruction,omitempty"`
	EditedFrom          string   `json:"editedFrom,omitempty"`
	ReferenceImageCount int      `json:"referenceImageCount"`
	ReferenceImageFiles []string `json:"referenceImageFiles,omitempty"`
	OperationID         string   `json:"operationId"`
}

type imageTasksResponse struct {
	Tasks []imageTask `json:"tasks"`
}

type productTask struct {
	ID                  string        `json:"id"`
	Name                string        `json:"name"`
	ProductName         string        `json:"productName"`
	TaskTime            string        `json:"taskTime"`
	CreatedAt           string        `json:"createdAt"`
	UpdatedAt           string        `json:"updatedAt"`
	ProductInfo         string        `json:"productInfo,omitempty"`
	Country             string        `json:"country,omitempty"`
	Category            string        `json:"category,omitempty"`
	PriceBand           string        `json:"priceBand,omitempty"`
	TextModel           string        `json:"textModel,omitempty"`
	ImageModel          string        `json:"imageModel,omitempty"`
	ImageSize           string        `json:"imageSize,omitempty"`
	ImageQuality        string        `json:"imageQuality,omitempty"`
	ReferenceImageCount int           `json:"referenceImageCount"`
	ReferenceImageFiles []string      `json:"referenceImageFiles,omitempty"`
	Audiences           []interface{} `json:"audiences,omitempty"`
	Scenarios           []interface{} `json:"scenarios,omitempty"`
	DetailedPrompts     []string      `json:"detailedPrompts,omitempty"`
	Images              []imageTask   `json:"images,omitempty"`
}

type productTaskPayload struct {
	ID              string        `json:"id"`
	ProductName     string        `json:"productName"`
	ProductInfo     string        `json:"productInfo"`
	Country         string        `json:"country"`
	Category        string        `json:"category"`
	PriceBand       string        `json:"priceBand"`
	TextModel       string        `json:"textModel"`
	ImageModel      string        `json:"imageModel"`
	ImageSize       string        `json:"imageSize"`
	ImageQuality    string        `json:"imageQuality"`
	ReferenceImages []string      `json:"referenceImages"`
	Audiences       []interface{} `json:"audiences"`
	Scenarios       []interface{} `json:"scenarios"`
	DetailedPrompts []string      `json:"detailedPrompts"`
	Images          []imageTask   `json:"images"`
}

type productTasksResponse struct {
	Tasks []productTask `json:"tasks"`
}

type productTaskDetailResponse struct {
	Task            productTask          `json:"task"`
	ReferenceImages []taskReferenceImage `json:"referenceImages"`
}

type taskReferenceImage struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

type imageTaskDetailResponse struct {
	Task            imageTask            `json:"task"`
	ReferenceImages []taskReferenceImage `json:"referenceImages"`
}

func main() {
	port := flag.Int("port", 4174, "local server port")
	root := flag.String("root", ".", "static file root")
	dataRoot := flag.String("data", "data", "local operation data directory")
	proxy := flag.String("proxy", "", "HTTP proxy for outbound OpenRouter/API requests, for example http://127.0.0.1:10809")
	flag.Parse()

	absRoot, err := filepath.Abs(*root)
	if err != nil {
		fatal(err)
	}
	absData, err := filepath.Abs(*dataRoot)
	if err != nil {
		fatal(err)
	}

	s := &server{
		port:     *port,
		root:     absRoot,
		dataRoot: absData,
		proxyURL: normalizeProxyURL(*proxy),
		client:   newHTTPClient(*proxy),
	}

	if err := os.MkdirAll(absData, 0755); err != nil {
		fatal(err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/generate-text", s.handleGenerateText)
	mux.HandleFunc("/api/generate-image", s.handleGenerateImage)
	mux.HandleFunc("/api/cutout-product", s.handleCutoutProduct)
	mux.HandleFunc("/api/image-tasks", s.handleImageTasks)
	mux.HandleFunc("/api/product-tasks", s.handleProductTasks)
	mux.HandleFunc("/api/openrouter-models", s.handleOpenRouterModels)
	mux.HandleFunc("/api/network-check", s.handleNetworkCheck)
	mux.HandleFunc("/api/assets/", s.handleAsset)
	mux.HandleFunc("/", s.handleStatic)

	addr := fmt.Sprintf("127.0.0.1:%d", *port)
	fmt.Printf("Serving %s at http://%s/\n", absRoot, addr)
	fmt.Printf("Saving operation data to %s\n", absData)
	if s.proxyURL != "" {
		fmt.Printf("Outbound proxy enabled: %s\n", s.proxyURL)
	}
	fatal(http.ListenAndServe(addr, mux))
}

func fatal(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func newHTTPClient(proxyValue string) *http.Client {
	transport := &http.Transport{
		Proxy: http.ProxyFromEnvironment,
	}
	proxyValue = normalizeProxyURL(proxyValue)
	if proxyValue != "" {
		parsed, err := url.Parse(proxyValue)
		if err != nil {
			fatal(fmt.Errorf("invalid proxy URL %q: %v", proxyValue, err))
		}
		transport.Proxy = http.ProxyURL(parsed)
	}
	return &http.Client{
		Timeout:   600 * time.Second,
		Transport: transport,
	}
}

func normalizeProxyURL(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		value = strings.TrimSpace(os.Getenv("OPENROUTER_PROXY"))
	}
	if value == "" {
		return ""
	}
	if !strings.Contains(value, "://") {
		value = "http://" + value
	}
	return value
}

func (s *server) handleGenerateText(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}

	var payload textRequest
	if err := decodeJSON(r.Body, &payload); err != nil {
		writeJSON(w, http.StatusBadRequest, apiError{Error: err.Error()})
		return
	}
	if strings.TrimSpace(payload.Model) == "" {
		payload.Model = "deepseek/deepseek-v4-flash"
	}
	if strings.TrimSpace(payload.Stage) == "" {
		payload.Stage = "text-generation"
	}
	if strings.TrimSpace(payload.Prompt) == "" {
		writeJSON(w, http.StatusBadRequest, apiError{Error: "Prompt is empty, so no text can be generated."})
		return
	}

	references := filterStrings(payload.ReferenceImages)
	id := newOperationID("text")
	record := operationRecord{
		ID:                  id,
		Type:                "text",
		CreatedAt:           time.Now().Format(time.RFC3339),
		Model:               payload.Model,
		Stage:               payload.Stage,
		Prompt:              payload.Prompt,
		Status:              "started",
		ReferenceImageCount: len(references),
	}
	record.ReferenceImageFiles = s.saveReferenceImages(id, references)

	userContent := interface{}(payload.Prompt)
	if len(references) > 0 {
		content := []interface{}{
			map[string]interface{}{
				"type": "text",
				"text": payload.Prompt + "\n\nAnalyze the uploaded product reference image(s) together with the product information. Ground the persona, usage scenario, and visual-scene reasoning in the real product shape, visible material, color, structure, scale, and likely use.",
			},
		}
		for _, referenceImage := range references {
			content = append(content, map[string]interface{}{
				"type": "image_url",
				"image_url": map[string]interface{}{
					"url": referenceImage,
				},
			})
		}
		userContent = content
	}

	body := map[string]interface{}{
		"model": payload.Model,
		"messages": []map[string]interface{}{
			{
				"role":    "system",
				"content": "You are a professional market research and visual strategy assistant for cross-border ecommerce operators. Follow the requested structure strictly and keep the requested machine-readable JSON block at the end.",
			},
			{
				"role":    "user",
				"content": userContent,
			},
		},
		"temperature": 0.55,
		"max_tokens":  12000,
	}
	record.OpenRouterRequest = body

	openRouterResponse, statusCode, err := s.callOpenRouter(body)
	record.OpenRouterStatusCode = statusCode
	record.OpenRouterResponse = openRouterResponse
	if err != nil {
		record.Status = "error"
		record.Error = err.Error()
		s.saveOperation(record)
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error(), Code: extractErrorCode(openRouterResponse)})
		return
	}

	text := repairMojibake(extractText(openRouterResponse))
	if strings.TrimSpace(text) == "" {
		record.Status = "error"
		record.Error = "OpenRouter did not return text for " + payload.Stage + "."
		s.saveOperation(record)
		writeJSON(w, http.StatusInternalServerError, apiError{Error: record.Error})
		return
	}

	record.Status = "success"
	record.ResponseText = text
	s.saveOperation(record)
	writeJSON(w, http.StatusOK, textResponse{Text: text, Model: payload.Model, Stage: payload.Stage})
}

func (s *server) handleGenerateImage(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}

	var payload imageRequest
	if err := decodeJSON(r.Body, &payload); err != nil {
		writeJSON(w, http.StatusBadRequest, apiError{Error: err.Error()})
		return
	}
	if strings.TrimSpace(payload.Model) == "" {
		payload.Model = "black-forest-labs/flux.2-pro"
	}
	if strings.TrimSpace(payload.Size) == "" {
		payload.Size = "1024x1024"
	}
	if strings.TrimSpace(payload.Quality) == "" {
		payload.Quality = "low"
	}
	if strings.TrimSpace(payload.Prompt) == "" {
		writeJSON(w, http.StatusBadRequest, apiError{Error: "Prompt is empty, so no image can be generated."})
		return
	}

	references := filterStrings(payload.ReferenceImages)
	if len(references) == 0 {
		writeJSON(w, http.StatusBadRequest, apiError{Error: "At least one product white-background reference image is required."})
		return
	}

	id := newOperationID("image")
	record := operationRecord{
		ID:                  id,
		Type:                "image",
		CreatedAt:           time.Now().Format(time.RFC3339),
		Model:               payload.Model,
		ProductName:         payload.ProductName,
		Country:             payload.Country,
		Category:            payload.Category,
		SceneTitle:          payload.SceneTitle,
		Audience:            payload.Audience,
		Size:                payload.Size,
		Quality:             payload.Quality,
		Prompt:              payload.Prompt,
		Status:              "started",
		ReferenceImageCount: len(references),
	}
	record.ReferenceImageFiles = s.saveReferenceImages(id, references)

	content := []interface{}{
		map[string]interface{}{
			"type": "text",
			"text": "Generate exactly one photorealistic ecommerce lifestyle SCENE image. The product must be based on the uploaded white-background product reference image(s): preserve the product shape, structure, visible materials, color, proportions, and key functional details. Do not invent a different product. Place the same product naturally into the described scene. Scene description: " + payload.Prompt,
		},
	}
	for _, referenceImage := range references {
		content = append(content, map[string]interface{}{
			"type": "image_url",
			"image_url": map[string]interface{}{
				"url": referenceImage,
			},
		})
	}

	body := map[string]interface{}{
		"model": payload.Model,
		"messages": []map[string]interface{}{
			{
				"role":    "user",
				"content": content,
			},
		},
		"modalities":   modalitiesForModel(payload.Model),
		"stream":       false,
		"image_config": imageConfig(payload.Size, payload.Quality),
	}
	record.OpenRouterRequest = body

	openRouterResponse, statusCode, err := s.callOpenRouter(body)
	record.OpenRouterStatusCode = statusCode
	record.OpenRouterResponse = openRouterResponse
	if err != nil {
		record.Status = "error"
		record.Error = err.Error()
		s.saveOperation(record)
		writeJSON(w, statusForError(openRouterResponse), apiError{Error: err.Error(), Code: extractErrorCode(openRouterResponse)})
		return
	}

	imageURL := extractImageURL(openRouterResponse)
	if strings.TrimSpace(imageURL) == "" {
		preview := compactJSON(openRouterResponse)
		if len(preview) > 1200 {
			preview = preview[:1200]
		}
		record.Status = "error"
		record.Error = "OpenRouter did not return image data. " + preview
		s.saveOperation(record)
		writeJSON(w, http.StatusInternalServerError, apiError{Error: record.Error})
		return
	}

	imageFile, saveErr := s.saveImageAsset(id, imageURL)
	record.Status = "success"
	record.Image = imageURL
	record.ImageFile = imageFile
	if saveErr != nil {
		record.Error = "Image returned, but local image copy failed: " + saveErr.Error()
	}
	task := s.saveImageTask(payload, record)
	if strings.TrimSpace(payload.TaskID) != "" {
		s.appendImageToProductTask(payload.TaskID, *task)
	}
	s.saveOperation(record)
	writeJSON(w, http.StatusOK, imageResponse{Image: imageURL, Task: task})
}

func (s *server) handleCutoutProduct(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}

	var payload cutoutRequest
	if err := decodeJSON(r.Body, &payload); err != nil {
		writeJSON(w, http.StatusBadRequest, apiError{Error: err.Error()})
		return
	}
	if strings.TrimSpace(payload.Model) == "" {
		payload.Model = "black-forest-labs/flux.2-pro"
	}
	if strings.TrimSpace(payload.Size) == "" {
		payload.Size = "1024x1024"
	}
	if strings.TrimSpace(payload.Quality) == "" {
		payload.Quality = "low"
	}
	references := filterStrings(payload.ReferenceImages)
	if len(references) == 0 {
		writeJSON(w, http.StatusBadRequest, apiError{Error: "At least one product image is required for cutout."})
		return
	}

	id := newOperationID("cutout")
	prompt := buildCutoutPrompt(payload)

	record := operationRecord{
		ID:                  id,
		Type:                "cutout",
		CreatedAt:           time.Now().Format(time.RFC3339),
		Model:               payload.Model,
		ProductName:         payload.ProductName,
		Size:                payload.Size,
		Quality:             payload.Quality,
		Prompt:              prompt,
		Status:              "started",
		ReferenceImageCount: len(references),
	}
	record.ReferenceImageFiles = s.saveReferenceImages(id, references)

	content := []interface{}{
		map[string]interface{}{
			"type": "text",
			"text": prompt,
		},
	}
	for _, referenceImage := range references {
		content = append(content, map[string]interface{}{
			"type": "image_url",
			"image_url": map[string]interface{}{
				"url": referenceImage,
			},
		})
	}

	body := map[string]interface{}{
		"model": payload.Model,
		"messages": []map[string]interface{}{
			{
				"role":    "user",
				"content": content,
			},
		},
		"modalities":   modalitiesForModel(payload.Model),
		"stream":       false,
		"image_config": imageConfig(payload.Size, payload.Quality),
	}
	record.OpenRouterRequest = body

	openRouterResponse, statusCode, err := s.callOpenRouter(body)
	record.OpenRouterStatusCode = statusCode
	record.OpenRouterResponse = openRouterResponse
	if err != nil {
		record.Status = "error"
		record.Error = err.Error()
		s.saveOperation(record)
		writeJSON(w, statusForError(openRouterResponse), apiError{Error: err.Error(), Code: extractErrorCode(openRouterResponse)})
		return
	}

	imageURL := extractImageURL(openRouterResponse)
	if strings.TrimSpace(imageURL) == "" {
		preview := compactJSON(openRouterResponse)
		if len(preview) > 1200 {
			preview = preview[:1200]
		}
		record.Status = "error"
		record.Error = "OpenRouter did not return cutout image data. " + preview
		s.saveOperation(record)
		writeJSON(w, http.StatusInternalServerError, apiError{Error: record.Error})
		return
	}

	imageFile, saveErr := s.saveImageAsset(id, imageURL)
	imageSrc := imageURL
	if imageFile != "" {
		if assetURL := s.assetURL(imageFile); assetURL != "" {
			imageSrc = assetURL
		}
	}
	record.Status = "success"
	record.Image = imageURL
	record.ImageFile = imageFile
	if saveErr != nil {
		record.Error = "Image returned, but local image copy failed: " + saveErr.Error()
	}
	s.saveOperation(record)
	writeJSON(w, http.StatusOK, cutoutResponse{
		Image:       imageURL,
		ImageSrc:    imageSrc,
		ImageFile:   imageFile,
		OperationID: id,
	})
}

func buildCutoutPrompt(payload cutoutRequest) string {
	productName := strings.TrimSpace(payload.ProductName)
	size := strings.TrimSpace(payload.Size)
	if size == "" {
		size = "1024x1024"
	}

	var b strings.Builder
	b.WriteString("Use the ai-image-workflow product cutout skill rules. Create exactly one ecommerce white-background product cutout image from the uploaded product photo(s).\n\n")
	if productName != "" {
		b.WriteString("Product name: ")
		b.WriteString(productName)
		b.WriteString(".\n\n")
	}

	b.WriteString(`# Cutout Priority Order
Apply this priority order whenever any instructions conflict:
1. Faithful restoration of the original visible product.
2. High-confidence support-prop removal.
3. Fixed-size uniform fit.
4. Reflection / unknown-material no-hallucination.
5. Material-specific edge handling.
6. Centering / beautification.

# Faithful Restoration
- Keep only the product pixels, visible structures, crop state, perspective, proportions, color, labels, texture, material cues, holes, fibers, transparent edges, highlights, reflections, and details that are already visible in the original image.
- Do not extend, complete, invent, repaint, straighten, symmetrize, beautify, or redesign the product.
- If the product is cropped by the original image edge, preserve that true cropped state. Do not draw back any off-frame product parts.
- Replace the background, studio wall, tabletop, floor line, stains, dust, seams, and non-product environment with pure white #FFFFFF.

# High-Confidence Support Prop Removal
- Automatically remove objects that are high-confidence non-sale photography props: support cups, acrylic stands, transparent risers, temporary bases, clamps, boards, reflectors, display stands, tabletops, background paper, tape, and studio tools.
- Treat high-confidence support props as background even when transparent, reflective, same-colored, or visible through the product.
- Remove all prop pixels, outlines, refractions, highlights, shadows, dark edges, bright edges, residual reflections, and ghost traces.
- Use minimal in-painting only where a high-confidence support prop occludes the real product bottom. Do not use in-painting to complete off-frame product structure or improve the product.

# Fixed-Size Uniform Fit
`)
	if strings.Contains(size, "1024") || strings.EqualFold(size, "1:1") {
		b.WriteString("- Output a 1024x1024 px square image unless the selected model enforces an equivalent square canvas.\n")
	} else {
		b.WriteString("- Use the requested output size/aspect ratio selected by the user.\n")
	}
	b.WriteString(`- Place the complete visible product cutout inside the final canvas by uniform scaling only.
- Add pure-white padding where needed. Never crop visible product pixels, never stretch, never squeeze, and never fill the canvas by inventing product parts.
- Keep about 4%-8% pure-white safe margin when possible. For tall or wide products, larger padding on the short side is acceptable.

# Reflection / Unknown-Material No-Hallucination
- Treat product reflections, highlights, mirror bright spots, local overexposure, environment reflections, dark reflections, color refraction edges, and transparent refraction lines as original visible pixels, not as missing information to regenerate.
- If a local area is unclear because of glare, overexposure, blur, transparency, reflection, or low contrast, preserve its original shape, brightness, color boundary, and texture direction conservatively.
- Do not guess the material and turn uncertain regions into invented metal, glass, plastic, leather, ceramic, fabric, seams, grooves, screws, holes, rims, refraction planes, decorative pieces, or new structural edges.
- Do not make reflective areas more complete, clearer, more symmetrical, or more logical than the original. Reflection-caused information loss must not be filled with imagination.

# Material Edge Handling
- Use material rules only to preserve true difficult edges: metal highlights, glass/acrylic transparency, liquid boundaries, mesh holes, fur/fabric fibers, same-color low-contrast boundaries, and tiny cutout gaps.
- Material rules must never override faithful restoration, support-prop removal, fixed-size fitting, or unknown-material fallback.
- For fur/fabric, keep natural loose fibers and fuzzy edges. For transparent materials, keep real transparent contours, refraction, and product-owned highlights while removing background color spill. For mesh/openwork, keep holes and thin struts without filling them.

# Prohibited
No hallucinated details, invented material, guessed texture, synthetic seam, fake screw, fake groove, fake reflection, fake refraction, added rim, added border, added highlight, added shadow, added product part, reconstructed pattern, beautified material, sharpened imaginary detail, over-cleaned reflection, symmetry correction, material replacement, extra props, people, text, logos, watermark, decorative scene, collage, frame, or multiple views.

# Output Audit
Before final output, verify:
1. The result preserves only the original visible saleable product, with no invented structure or material.
2. Reflections, highlights, glare, overexposure, refraction, and uncertain material regions remain faithful to the original and do not contain hallucinated details.
3. High-confidence support props and studio background traces are fully removed.
4. All visible product pixels fit inside the final canvas with pure white #FFFFFF background.
5. The product was not stretched, cropped, redesigned, or beautified beyond background replacement and edge cleanup.
`)
	return b.String()
}

func (s *server) handleProductTasks(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodPost {
		var payload productTaskPayload
		if err := decodeJSON(r.Body, &payload); err != nil {
			writeJSON(w, http.StatusBadRequest, apiError{Error: err.Error()})
			return
		}
		task, err := s.saveProductTask(payload)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, productTaskDetailResponse{
			Task:            task,
			ReferenceImages: s.loadProductReferenceDataURLs(task),
		})
		return
	}
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}
	if id := strings.TrimSpace(r.URL.Query().Get("id")); id != "" {
		task, err := s.loadProductTask(id)
		if err != nil {
			writeJSON(w, http.StatusNotFound, apiError{Error: err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, productTaskDetailResponse{
			Task:            task,
			ReferenceImages: s.loadProductReferenceDataURLs(task),
		})
		return
	}
	tasks, err := s.loadProductTasks()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, productTasksResponse{Tasks: tasks})
}

func (s *server) handleNetworkCheck(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}
	req, err := http.NewRequest(http.MethodGet, "https://api.ipify.org?format=json", nil)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	resp, err := s.client.Do(req)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]interface{}{
			"error": err.Error(),
			"proxy": s.proxyURL,
		})
		return
	}
	defer resp.Body.Close()
	bodyBytes, err := ioutil.ReadAll(resp.Body)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	var payload map[string]interface{}
	if err := json.Unmarshal(bodyBytes, &payload); err != nil {
		payload = map[string]interface{}{
			"raw": string(bodyBytes),
		}
	}
	payload["proxy"] = s.proxyURL
	payload["status"] = resp.StatusCode
	writeJSON(w, http.StatusOK, payload)
}

func (s *server) handleImageTasks(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}
	if id := strings.TrimSpace(r.URL.Query().Get("id")); id != "" {
		task, err := s.loadImageTask(id)
		if err != nil {
			writeJSON(w, http.StatusNotFound, apiError{Error: err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, imageTaskDetailResponse{
			Task:            task,
			ReferenceImages: s.loadReferenceDataURLs(task),
		})
		return
	}
	tasks, err := s.loadImageTasks()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, imageTasksResponse{Tasks: tasks})
}

func (s *server) handleOpenRouterModels(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}

	input := strings.TrimSpace(r.URL.Query().Get("input"))
	output := strings.TrimSpace(r.URL.Query().Get("output"))

	req, err := http.NewRequest(http.MethodGet, openRouterModelsURL, nil)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	req.Header.Set("Accept", "application/json")

	resp, err := s.client.Do(req)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	defer resp.Body.Close()

	responseBytes, err := ioutil.ReadAll(resp.Body)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		writeJSON(w, resp.StatusCode, apiError{Error: string(responseBytes)})
		return
	}

	var parsed map[string]interface{}
	if err := json.Unmarshal(responseBytes, &parsed); err != nil {
		writeJSON(w, http.StatusInternalServerError, apiError{Error: err.Error()})
		return
	}

	models := []openRouterModel{}
	if data, ok := parsed["data"].([]interface{}); ok {
		for _, rawModel := range data {
			item, ok := rawModel.(map[string]interface{})
			if !ok {
				continue
			}
			architecture, _ := item["architecture"].(map[string]interface{})
			if input != "" && !modalitiesContain(architecture["input_modalities"], input) {
				continue
			}
			if output != "" && !modalitiesContain(architecture["output_modalities"], output) {
				continue
			}
			id, _ := item["id"].(string)
			if strings.TrimSpace(id) == "" {
				continue
			}
			name, _ := item["name"].(string)
			modality, _ := architecture["modality"].(string)
			model := openRouterModel{
				ID:       id,
				Name:     name,
				Modality: modality,
			}
			if contextLength, ok := item["context_length"].(float64); ok {
				model.ContextLength = int(contextLength)
			}
			models = append(models, model)
		}
	}
	sort.Slice(models, func(i, j int) bool {
		return models[i].ID < models[j].ID
	})
	writeJSON(w, http.StatusOK, openRouterModelsResponse{Models: models})
}

func (s *server) callOpenRouter(body interface{}) (map[string]interface{}, int, error) {
	apiKey := strings.TrimSpace(os.Getenv("OPENROUTER_API_KEY"))
	if apiKey == "" {
		return nil, 0, errors.New("OPENROUTER_API_KEY is not configured. Set it as a user environment variable, then try again.")
	}

	bodyBytes, err := json.Marshal(body)
	if err != nil {
		return nil, 0, err
	}

	req, err := http.NewRequest(http.MethodPost, openRouterURL, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json; charset=utf-8")
	req.Header.Set("HTTP-Referer", fmt.Sprintf("http://127.0.0.1:%d/", s.port))
	req.Header.Set("X-Title", "Cross-border Ecommerce AI Image Tool")

	resp, err := s.client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()

	responseBytes, err := ioutil.ReadAll(resp.Body)
	if err != nil {
		return nil, resp.StatusCode, err
	}

	var parsed map[string]interface{}
	if len(responseBytes) > 0 {
		if err := json.Unmarshal(responseBytes, &parsed); err != nil {
			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				return nil, resp.StatusCode, err
			}
			return map[string]interface{}{"raw": string(responseBytes)}, resp.StatusCode, errors.New(string(responseBytes))
		}
	}
	if parsed == nil {
		parsed = map[string]interface{}{}
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return parsed, resp.StatusCode, errors.New(extractErrorMessage(parsed))
	}
	return parsed, resp.StatusCode, nil
}

func (s *server) handleAsset(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}

	relativePath, err := url.PathUnescape(strings.TrimPrefix(r.URL.Path, "/api/assets/"))
	if err != nil || strings.TrimSpace(relativePath) == "" {
		http.NotFound(w, r)
		return
	}
	fullPath := filepath.Join(s.dataRoot, filepath.FromSlash(relativePath))
	resolved, err := filepath.Abs(fullPath)
	if err != nil || !isInside(s.dataRoot, resolved) {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	info, err := os.Stat(resolved)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
	w.Header().Set("Pragma", "no-cache")
	http.ServeFile(w, r, resolved)
}

func (s *server) handleStatic(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeJSON(w, http.StatusMethodNotAllowed, apiError{Error: "Method not allowed"})
		return
	}

	requestPath, err := url.PathUnescape(strings.TrimPrefix(r.URL.Path, "/"))
	if err != nil {
		http.NotFound(w, r)
		return
	}
	if strings.TrimSpace(requestPath) == "" {
		requestPath = "index.html"
	}

	fullPath := filepath.Join(s.root, filepath.FromSlash(requestPath))
	resolved, err := filepath.Abs(fullPath)
	if err != nil || !isInside(s.root, resolved) {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}

	info, err := os.Stat(resolved)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	extension := strings.ToLower(filepath.Ext(resolved))
	if contentType := mime.TypeByExtension(extension); contentType != "" {
		if strings.HasPrefix(contentType, "text/") || extension == ".js" || extension == ".json" {
			if !strings.Contains(strings.ToLower(contentType), "charset=") {
				contentType += "; charset=utf-8"
			}
		}
		w.Header().Set("Content-Type", contentType)
	} else if extension == ".js" {
		w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
	}
	w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
	w.Header().Set("Pragma", "no-cache")
	http.ServeFile(w, r, resolved)
}

func decodeJSON(r io.Reader, target interface{}) error {
	decoder := json.NewDecoder(r)
	return decoder.Decode(target)
}

func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func modalitiesContain(value interface{}, target string) bool {
	target = strings.ToLower(strings.TrimSpace(target))
	if target == "" {
		return true
	}
	items, ok := value.([]interface{})
	if !ok {
		return false
	}
	for _, item := range items {
		text, ok := item.(string)
		if ok && strings.ToLower(strings.TrimSpace(text)) == target {
			return true
		}
	}
	return false
}

func extractText(response map[string]interface{}) string {
	message := firstMessage(response)
	if message == nil {
		return ""
	}
	if content, ok := message["content"].(string); ok {
		return content
	}
	return ""
}

func extractImageURL(response map[string]interface{}) string {
	message := firstMessage(response)
	if message == nil {
		return ""
	}

	if images, ok := message["images"].([]interface{}); ok && len(images) > 0 {
		if url := imageURLFromPart(images[0]); url != "" {
			return url
		}
	}

	if content, ok := message["content"].([]interface{}); ok {
		for _, part := range content {
			if url := imageURLFromPart(part); url != "" {
				return url
			}
		}
	}
	return ""
}

func imageURLFromPart(value interface{}) string {
	part, ok := value.(map[string]interface{})
	if !ok {
		return ""
	}
	if imageURL, ok := part["image_url"].(map[string]interface{}); ok {
		if url, ok := imageURL["url"].(string); ok {
			return url
		}
	}
	if imageURL, ok := part["imageUrl"].(map[string]interface{}); ok {
		if url, ok := imageURL["url"].(string); ok {
			return url
		}
	}
	if url, ok := part["url"].(string); ok {
		return url
	}
	if b64, ok := part["b64_json"].(string); ok {
		return "data:image/png;base64," + b64
	}
	return ""
}

func firstMessage(response map[string]interface{}) map[string]interface{} {
	choices, ok := response["choices"].([]interface{})
	if !ok || len(choices) == 0 {
		return nil
	}
	choice, ok := choices[0].(map[string]interface{})
	if !ok {
		return nil
	}
	message, ok := choice["message"].(map[string]interface{})
	if !ok {
		return nil
	}
	return message
}

func extractErrorMessage(response map[string]interface{}) string {
	if response == nil {
		return "OpenRouter request failed."
	}
	if errValue, ok := response["error"].(map[string]interface{}); ok {
		message, _ := errValue["message"].(string)
		if message == "" {
			message = compactJSON(errValue)
		}
		if metadata, ok := errValue["metadata"].(map[string]interface{}); ok {
			if raw, ok := metadata["raw"].(string); ok && raw != "" {
				message += " | " + raw
			}
		}
		if code, ok := errValue["code"].(string); ok && code != "" {
			message += " (" + code + ")"
		}
		return message
	}
	if raw, ok := response["raw"].(string); ok && raw != "" {
		return raw
	}
	return compactJSON(response)
}

func extractErrorCode(response map[string]interface{}) string {
	if response == nil {
		return ""
	}
	if errValue, ok := response["error"].(map[string]interface{}); ok {
		if code, ok := errValue["code"].(string); ok {
			return code
		}
	}
	return ""
}

func statusForError(response map[string]interface{}) int {
	if extractErrorCode(response) == "billing_hard_limit_reached" {
		return http.StatusPaymentRequired
	}
	return http.StatusInternalServerError
}

func modalitiesForModel(model string) []string {
	if strings.HasPrefix(model, "openai/") || strings.HasPrefix(model, "google/") {
		return []string{"image", "text"}
	}
	return []string{"image"}
}

func imageConfig(size, quality string) map[string]string {
	aspectRatio := "1:1"
	if size == "1536x1024" {
		aspectRatio = "3:2"
	} else if size == "1024x1536" {
		aspectRatio = "2:3"
	}

	imageSize := "1K"
	if quality == "high" {
		imageSize = "2K"
	}

	return map[string]string{
		"aspect_ratio": aspectRatio,
		"image_size":   imageSize,
	}
}

func filterStrings(values []string) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value != "" {
			result = append(result, value)
		}
	}
	return result
}

func newOperationID(prefix string) string {
	buf := make([]byte, 4)
	_, _ = rand.Read(buf)
	return fmt.Sprintf("%s-%s-%s", prefix, time.Now().Format("20060102-150405-000000000"), hex.EncodeToString(buf))
}

func (s *server) saveOperation(record operationRecord) {
	day := time.Now().Format("2006-01-02")
	dir := filepath.Join(s.dataRoot, "operations", day)
	if err := os.MkdirAll(dir, 0755); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return
	}

	bytes, err := json.MarshalIndent(record, "", "  ")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return
	}
	if err := ioutil.WriteFile(filepath.Join(dir, record.ID+".json"), bytes, 0644); err != nil {
		fmt.Fprintln(os.Stderr, err)
	}

	indexPath := filepath.Join(s.dataRoot, "operations.jsonl")
	line, err := json.Marshal(record)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return
	}
	file, err := os.OpenFile(indexPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0644)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return
	}
	defer file.Close()
	_, _ = file.Write(append(line, '\n'))
}

func (s *server) saveProductTask(payload productTaskPayload) (productTask, error) {
	now := time.Now()
	task := productTask{}
	if strings.TrimSpace(payload.ID) != "" {
		loaded, err := s.loadProductTask(payload.ID)
		if err == nil {
			task = loaded
		}
	}
	if task.ID == "" {
		task.ID = newOperationID("product")
		task.CreatedAt = now.Format(time.RFC3339)
		task.TaskTime = now.Format("2006-01-02 15:04:05")
	}
	productName := strings.TrimSpace(payload.ProductName)
	if productName == "" {
		productName = task.ProductName
	}
	if productName == "" {
		productName = "未命名产品"
	}
	task.ProductName = productName
	task.Name = productName + " " + task.TaskTime
	task.UpdatedAt = now.Format(time.RFC3339)
	task.ProductInfo = payload.ProductInfo
	task.Country = payload.Country
	task.Category = payload.Category
	task.PriceBand = payload.PriceBand
	task.TextModel = payload.TextModel
	task.ImageModel = payload.ImageModel
	task.ImageSize = payload.ImageSize
	task.ImageQuality = payload.ImageQuality
	if payload.Audiences != nil {
		task.Audiences = payload.Audiences
	}
	if payload.Scenarios != nil {
		task.Scenarios = payload.Scenarios
	}
	if payload.DetailedPrompts != nil {
		task.DetailedPrompts = payload.DetailedPrompts
	}
	if payload.Images != nil {
		task.Images = payload.Images
	}
	references := filterStrings(payload.ReferenceImages)
	if len(references) > 0 {
		task.ReferenceImageFiles = s.saveProductReferenceImages(task.ID, references)
		task.ReferenceImageCount = len(task.ReferenceImageFiles)
	}
	if err := s.writeProductTask(task); err != nil {
		return task, err
	}
	return task, nil
}

func (s *server) appendImageToProductTask(taskID string, image imageTask) {
	task, err := s.loadProductTask(taskID)
	if err != nil {
		return
	}
	task.Images = append([]imageTask{image}, task.Images...)
	task.UpdatedAt = time.Now().Format(time.RFC3339)
	if image.Model != "" {
		task.ImageModel = image.Model
	}
	if image.Size != "" {
		task.ImageSize = image.Size
	}
	if image.Quality != "" {
		task.ImageQuality = image.Quality
	}
	if err := s.writeProductTask(task); err != nil {
		fmt.Fprintln(os.Stderr, err)
	}
}

func (s *server) writeProductTask(task productTask) error {
	dir := filepath.Join(s.dataRoot, "product-tasks")
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	bytes, err := json.MarshalIndent(task, "", "  ")
	if err != nil {
		return err
	}
	return ioutil.WriteFile(filepath.Join(dir, task.ID+".json"), bytes, 0644)
}

func (s *server) loadProductTasks() ([]productTask, error) {
	dir := filepath.Join(s.dataRoot, "product-tasks")
	entries, err := ioutil.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return []productTask{}, nil
		}
		return nil, err
	}
	tasks := []productTask{}
	for _, entry := range entries {
		if entry.IsDir() || strings.ToLower(filepath.Ext(entry.Name())) != ".json" {
			continue
		}
		task, err := s.readProductTaskFile(filepath.Join(dir, entry.Name()))
		if err != nil {
			continue
		}
		tasks = append(tasks, task)
	}
	sort.Slice(tasks, func(i, j int) bool {
		return tasks[i].UpdatedAt > tasks[j].UpdatedAt
	})
	return tasks, nil
}

func (s *server) loadProductTask(id string) (productTask, error) {
	path := filepath.Join(s.dataRoot, "product-tasks", id+".json")
	task, err := s.readProductTaskFile(path)
	if err == nil {
		return task, nil
	}
	tasks, listErr := s.loadProductTasks()
	if listErr != nil {
		return productTask{}, listErr
	}
	for _, task := range tasks {
		if task.ID == id {
			return task, nil
		}
	}
	return productTask{}, errors.New("Product task not found.")
}

func (s *server) readProductTaskFile(path string) (productTask, error) {
	bytes, err := ioutil.ReadFile(path)
	if err != nil {
		return productTask{}, err
	}
	var task productTask
	if err := json.Unmarshal(bytes, &task); err != nil {
		return productTask{}, err
	}
	for index := range task.Images {
		if task.Images[index].ImageSrc == "" && task.Images[index].ImageFile != "" {
			task.Images[index].ImageSrc = s.assetURL(task.Images[index].ImageFile)
		}
		if task.Images[index].ImageSrc == "" {
			task.Images[index].ImageSrc = task.Images[index].Image
		}
	}
	return task, nil
}

func (s *server) saveProductReferenceImages(taskID string, images []string) []string {
	paths := []string{}
	for index, image := range images {
		path, err := s.saveDataURL(filepath.Join("product-references", taskID), fmt.Sprintf("reference-%02d", index+1), image)
		if err == nil && path != "" {
			paths = append(paths, path)
		}
	}
	return paths
}

func (s *server) loadProductReferenceDataURLs(task productTask) []taskReferenceImage {
	images := []taskReferenceImage{}
	for _, path := range task.ReferenceImageFiles {
		dataURL, err := fileToDataURL(path)
		if err != nil || dataURL == "" {
			continue
		}
		images = append(images, taskReferenceImage{Name: filepath.Base(path), URL: dataURL})
	}
	return images
}

func (s *server) saveImageTask(payload imageRequest, record operationRecord) *imageTask {
	productName := strings.TrimSpace(payload.ProductName)
	if productName == "" {
		productName = "未命名产品"
	}
	taskTime := time.Now().Format("2006-01-02 15:04:05")
	task := imageTask{
		ID:                  record.ID,
		Name:                productName + " " + taskTime,
		ProductName:         productName,
		TaskTime:            taskTime,
		CreatedAt:           record.CreatedAt,
		Model:               record.Model,
		Size:                record.Size,
		Quality:             record.Quality,
		Country:             payload.Country,
		Category:            payload.Category,
		SceneTitle:          payload.SceneTitle,
		Audience:            payload.Audience,
		Prompt:              record.Prompt,
		Image:               record.Image,
		ImageFile:           record.ImageFile,
		ImageSrc:            record.Image,
		ReferenceImageCount: record.ReferenceImageCount,
		ReferenceImageFiles: record.ReferenceImageFiles,
		OperationID:         record.ID,
	}
	if record.ImageFile != "" {
		if assetURL := s.assetURL(record.ImageFile); assetURL != "" {
			task.ImageSrc = assetURL
		}
	}

	dir := filepath.Join(s.dataRoot, "tasks")
	if err := os.MkdirAll(dir, 0755); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return &task
	}
	bytes, err := json.MarshalIndent(task, "", "  ")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return &task
	}
	filename := safeFilename(task.Name) + "-" + record.ID + ".json"
	if err := ioutil.WriteFile(filepath.Join(dir, filename), bytes, 0644); err != nil {
		fmt.Fprintln(os.Stderr, err)
	}
	return &task
}

func (s *server) loadImageTasks() ([]imageTask, error) {
	dir := filepath.Join(s.dataRoot, "tasks")
	entries, err := ioutil.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return []imageTask{}, nil
		}
		return nil, err
	}

	tasks := []imageTask{}
	for _, entry := range entries {
		if entry.IsDir() || strings.ToLower(filepath.Ext(entry.Name())) != ".json" {
			continue
		}
		bytes, err := ioutil.ReadFile(filepath.Join(dir, entry.Name()))
		if err != nil {
			continue
		}
		var task imageTask
		if err := json.Unmarshal(bytes, &task); err != nil {
			continue
		}
		if task.ImageSrc == "" && task.ImageFile != "" {
			task.ImageSrc = s.assetURL(task.ImageFile)
		}
		if task.ImageSrc == "" {
			task.ImageSrc = task.Image
		}
		tasks = append(tasks, task)
	}
	sort.Slice(tasks, func(i, j int) bool {
		return tasks[i].CreatedAt > tasks[j].CreatedAt
	})
	return tasks, nil
}

func (s *server) loadImageTask(id string) (imageTask, error) {
	tasks, err := s.loadImageTasks()
	if err != nil {
		return imageTask{}, err
	}
	for _, task := range tasks {
		if task.ID == id || task.OperationID == id {
			return task, nil
		}
	}
	return imageTask{}, errors.New("Image task not found.")
}

func (s *server) loadReferenceDataURLs(task imageTask) []taskReferenceImage {
	images := []taskReferenceImage{}
	for _, path := range task.ReferenceImageFiles {
		dataURL, err := fileToDataURL(path)
		if err != nil || dataURL == "" {
			continue
		}
		images = append(images, taskReferenceImage{
			Name: filepath.Base(path),
			URL:  dataURL,
		})
	}
	return images
}

func fileToDataURL(path string) (string, error) {
	bytes, err := ioutil.ReadFile(path)
	if err != nil {
		return "", err
	}
	mediaType := contentTypeFromExtension(filepath.Ext(path))
	if mediaType == "" {
		mediaType = "application/octet-stream"
	}
	return "data:" + mediaType + ";base64," + base64.StdEncoding.EncodeToString(bytes), nil
}

func (s *server) assetURL(absPath string) string {
	if strings.TrimSpace(absPath) == "" {
		return ""
	}
	resolved, err := filepath.Abs(absPath)
	if err != nil || !isInside(s.dataRoot, resolved) {
		return ""
	}
	rel, err := filepath.Rel(s.dataRoot, resolved)
	if err != nil {
		return ""
	}
	return "/api/assets/" + filepath.ToSlash(rel)
}

func (s *server) saveReferenceImages(operationID string, images []string) []string {
	paths := []string{}
	for index, image := range images {
		path, err := s.saveDataURL(filepath.Join("references", operationID), fmt.Sprintf("reference-%02d", index+1), image)
		if err == nil && path != "" {
			paths = append(paths, path)
		}
	}
	return paths
}

func (s *server) saveImageAsset(operationID string, imageURL string) (string, error) {
	if strings.HasPrefix(imageURL, "data:") {
		return s.saveDataURL("images", operationID, imageURL)
	}
	if strings.HasPrefix(imageURL, "http://") || strings.HasPrefix(imageURL, "https://") {
		req, err := http.NewRequest(http.MethodGet, imageURL, nil)
		if err != nil {
			return "", err
		}
		resp, err := s.client.Do(req)
		if err != nil {
			return "", err
		}
		defer resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return "", fmt.Errorf("download returned HTTP %d", resp.StatusCode)
		}
		bytes, err := ioutil.ReadAll(resp.Body)
		if err != nil {
			return "", err
		}
		extension := extensionFromContentType(resp.Header.Get("Content-Type"))
		if extension == "" {
			extension = ".png"
		}
		dir := filepath.Join(s.dataRoot, "images")
		if err := os.MkdirAll(dir, 0755); err != nil {
			return "", err
		}
		path := filepath.Join(dir, operationID+extension)
		if err := ioutil.WriteFile(path, bytes, 0644); err != nil {
			return "", err
		}
		return path, nil
	}
	return "", nil
}

func (s *server) saveDataURL(relativeDir, baseName, dataURL string) (string, error) {
	comma := strings.Index(dataURL, ",")
	if comma < 0 || !strings.HasPrefix(dataURL, "data:") {
		return "", errors.New("not a data URL")
	}

	header := dataURL[:comma]
	payload := dataURL[comma+1:]
	if !strings.Contains(header, ";base64") {
		return "", errors.New("data URL is not base64 encoded")
	}

	mediaType := strings.TrimPrefix(header, "data:")
	mediaType = strings.TrimSuffix(mediaType, ";base64")
	bytes, err := base64.StdEncoding.DecodeString(payload)
	if err != nil {
		return "", err
	}

	extension := extensionFromContentType(mediaType)
	if extension == "" {
		extension = ".bin"
	}
	dir := filepath.Join(s.dataRoot, filepath.FromSlash(relativeDir))
	if err := os.MkdirAll(dir, 0755); err != nil {
		return "", err
	}
	path := filepath.Join(dir, baseName+extension)
	if err := ioutil.WriteFile(path, bytes, 0644); err != nil {
		return "", err
	}
	return path, nil
}

func extensionFromContentType(contentType string) string {
	contentType = strings.ToLower(strings.TrimSpace(strings.Split(contentType, ";")[0]))
	switch contentType {
	case "image/png":
		return ".png"
	case "image/jpeg", "image/jpg":
		return ".jpg"
	case "image/webp":
		return ".webp"
	case "image/gif":
		return ".gif"
	default:
		return ""
	}
}

func contentTypeFromExtension(extension string) string {
	switch strings.ToLower(extension) {
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	default:
		return ""
	}
}

func compactJSON(value interface{}) string {
	bytes, err := json.Marshal(value)
	if err != nil {
		return fmt.Sprint(value)
	}
	return string(bytes)
}

func safeFilename(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "task"
	}
	replacer := strings.NewReplacer(
		"\\", "_",
		"/", "_",
		":", "_",
		"*", "_",
		"?", "_",
		"\"", "_",
		"<", "_",
		">", "_",
		"|", "_",
		"\r", "_",
		"\n", "_",
		"\t", "_",
	)
	value = replacer.Replace(value)
	for strings.Contains(value, "  ") {
		value = strings.Replace(value, "  ", " ", -1)
	}
	if len([]rune(value)) > 80 {
		runes := []rune(value)
		value = string(runes[:80])
	}
	return value
}

func repairMojibake(value string) string {
	if value == "" || !looksMojibake(value) {
		return value
	}
	current := value
	for i := 0; i < 3; i++ {
		if !looksMojibake(current) {
			break
		}
		bytes := make([]byte, 0, len(current))
		for _, r := range current {
			bytes = append(bytes, byte(r&0xff))
		}
		fixed := string(bytes)
		if fixed == current {
			break
		}
		current = fixed
	}
	return current
}

func looksMojibake(value string) bool {
	return strings.ContainsAny(value, "ÃÂâäåèéçæã¦")
}

func isInside(root, path string) bool {
	root = filepath.Clean(root)
	path = filepath.Clean(path)
	if root == path {
		return true
	}
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return false
	}
	return rel != "." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)) && rel != ".."
}
