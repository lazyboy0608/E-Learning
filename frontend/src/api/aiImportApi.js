import apiClient from './client';

export const aiImportApi = {
  parsePdf: async (file, { subjectId = null, useOcrMarkdown = false } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (subjectId) {
      formData.append('subject_id', String(subjectId));
    }
    if (useOcrMarkdown) {
      formData.append('use_ocr_markdown', '1');
    }

    const response = await apiClient.post('/ai/parse-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  },

  bulkCommitQuestions: async ({ subjectId, questions }) => {
    const response = await apiClient.post('/ai/questions/bulk-commit', {
      subject_id: Number(subjectId),
      questions,
    });
    return response.data;
  },
};

export default aiImportApi;
