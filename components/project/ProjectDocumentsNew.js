'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { Button, Card, Row, Col, Dropdown, Modal, Form, Badge, Breadcrumb, InputGroup, Spinner } from 'react-bootstrap';
import { databases, storage, Query, COLLECTIONS, DB_ID, BUCKET_DOCS, ID } from '@/lib/appwriteClient';
import { formatDateTime } from '@/lib/date';
import DocumentPreviewModal from './DocumentPreviewModal';
import DocumentHistoryModal from './DocumentHistoryModal';
import DocumentMoveModal from './DocumentMoveModal';
import { useLogframe } from '@/hooks/useLogframe';
import { reportFolderPath, reportTitle } from '@/lib/logframe/reportFolders';

export default function ProjectDocumentsNew({ project, user, showToast, canManage: canManageProp, canUpload: canUploadProp }) {
  const [documents, setDocuments] = useState([]);
  const [folders, setFolders] = useState([]);
  const [currentFolder, setCurrentFolder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'list'
  const [sortOption, setSortOption] = useState('date_desc');
  const [dragActive, setDragActive] = useState(false);

  // Modals
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);

  // Selected items for actions
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [moveItem, setMoveItem] = useState(null);

  // Upload form
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('other');
  const [uploadFolderId, setUploadFolderId] = useState(null);
  // Reports are filed by logframe code: Reports › Outcome 2 › Output 2.1 › Activity 2.1.3.
  const [uploadCode, setUploadCode] = useState('');
  const logframe = useLogframe(project?.$id);
  const logframeItems = logframe.data?.items || [];
  const isReport = uploadCategory === 'report';
  let reportPath = null;
  try { reportPath = isReport && uploadCode ? reportFolderPath(logframeItems, uploadCode) : null; } catch { reportPath = null; }
  const [uploadIsClientVisible, setUploadIsClientVisible] = useState(false);
  const [uploadIsStaffVisible, setUploadIsStaffVisible] = useState(true);
  const [uploadStaffList, setUploadStaffList] = useState([]);
  const [uploadClientList, setUploadClientList] = useState([]);

  // Folder form
  const [folderName, setFolderName] = useState('');
  const [folderIsClientVisible, setFolderIsClientVisible] = useState(false);
  const [folderIsStaffVisible, setFolderIsStaffVisible] = useState(true);
  const [folderStaffList, setFolderStaffList] = useState([]);
  const [folderClientList, setFolderClientList] = useState([]);

  // Rename form
  const [renameValue, setRenameValue] = useState('');

  // Permissions form
  const [permIsClientVisible, setPermIsClientVisible] = useState(false);
  const [permIsStaffVisible, setPermIsStaffVisible] = useState(true);
  const [permStaffList, setPermStaffList] = useState([]);
  const [permClientList, setPermClientList] = useState([]);

  // Replace file
  const [replaceFile, setReplaceFile] = useState(null);

  // Staff and client lists for selection
  const [staffMembers, setStaffMembers] = useState([]);
  const [clients, setClients] = useState([]);
  const requesterId = user?.accountId || user?.authUser?.$id;

  // Use props for permission checks (computed by parent based on project team roles)
  const canManage = canManageProp !== undefined ? canManageProp : user?.isAdmin;
  const canUpload = canUploadProp !== undefined ? canUploadProp : user?.isAdmin;

  useEffect(() => {
    if (project?.$id) {
      loadFolders();
      loadDocuments();
      loadStaffAndClients();
    }
  }, [project, currentFolder]);

  const loadStaffAndClients = async () => {
    try {
      // Load staff members from project team
      const teamResponse = await authenticatedFetch(`/api/projects/${project.$id}/members?requesterId=${requesterId}`);
      if (teamResponse.ok) {
        const teamData = await teamResponse.json();
        // Filter out clients from staff members list
        setStaffMembers((teamData.members || []).filter(m => m.userType !== 'client'));
      }

      // Load clients from organization
      if (project.clientId) {
        const clientsResponse = await databases.listDocuments(
          DB_ID,
          COLLECTIONS.USERS,
          [
            Query.contains('clientOrganizationIds', [project.clientId]),
            Query.equal('userType', 'client'),
            Query.limit(100)
          ]
        );
        setClients(clientsResponse.documents || []);
      }
    } catch (err) {
      console.error('Failed to load staff/clients:', err);
    }
  };

  const loadFolders = async () => {
    try {
      const response = await fetch(`/api/documents/folders?projectId=${project.$id}&requesterId=${requesterId}&isClient=false`);
      const data = await response.json();

      if (response.ok) {
        setFolders(data.folders || []);
      } else {
        showToast('Failed to load folders', 'danger');
      }
    } catch (err) {
      console.error('Failed to load folders:', err);
      showToast('Failed to load folders', 'danger');
    }
  };

  const loadDocuments = async () => {
    try {
      setLoading(true);
      const parentFolderId = currentFolder?.$id || 'null';
      const response = await fetch(
        `/api/documents?projectId=${project.$id}&parentFolderId=${parentFolderId}&requesterId=${requesterId}&isClient=false`
      );
      const data = await response.json();

      if (response.ok) {
        setDocuments(data.documents || []);
      } else {
        showToast('Failed to load documents', 'danger');
      }
    } catch (err) {
      console.error('Failed to load documents:', err);
      showToast('Failed to load documents', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (!canUpload) return;

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setUploadFile(file);
      setUploadTitle(file.name);
      setShowUploadModal(true);
    }
  };

  const handleMoveItem = async (item, targetFolderId) => {
    // Only proceed if target is different
    if (targetFolderId === (currentFolder?.$id || null)) return;
    if (item.parentFolderId === targetFolderId) return;

    try {
      const endpoint = item.title ? `/api/documents/${item.$id}` : `/api/documents/folders`;
      const body = item.title ? {
        requesterId,
        parentFolderId: targetFolderId
      } : {
        folderId: item.$id,
        requesterId,
        parentFolderId: targetFolderId
      };

      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error('Failed to move item');

      showToast('Item moved successfully!', 'success');
      loadDocuments();
      loadFolders();
    } catch (err) {
      showToast(err.message || 'Failed to move item', 'danger');
    }
  };

  const openMoveModal = (item) => {
    setMoveItem(item);
    setShowMoveModal(true);
  };

  const handleUploadDocument = async () => {
    if (!uploadFile || !uploadTitle.trim()) {
      showToast('Please select a file and provide a title', 'warning');
      return;
    }

    if (isReport && logframeItems.length && !uploadCode) {
      showToast('Choose the logframe code this report is for, so it is filed in the right folder.', 'warning');
      return;
    }

    setUploading(true);
    try {
      // 0. Reports: find (or create) the folder for their logframe code.
      let reportFolderId = null;
      if (isReport && uploadCode) {
        const folderResponse = await authenticatedFetch(`/api/projects/${project.$id}/report-folder`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: uploadCode }),
        });
        const folderData = await folderResponse.json().catch(() => ({}));
        if (!folderResponse.ok) throw new Error(folderData.error || 'The report folder could not be prepared.');
        reportFolderId = folderData.folderId;
      }

      // 1. Upload to Storage
      const docId = ID.unique();
      console.log('Uploading document with ID:', docId);
      const uploadedFile = await storage.createFile(BUCKET_DOCS, docId, uploadFile);

      // 2. Register document via API
      const response = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: docId,
          projectId: project.$id,
          organizationId: project.organizationId,
          projectTeamId: project.projectTeamId,
          uploaderId: requesterId,
          title: isReport ? reportTitle(uploadCode, uploadTitle) : uploadTitle,
          category: uploadCategory,
          fileId: uploadedFile.$id,
          mimeType: uploadFile.type,
          sizeBytes: uploadFile.size,
          requesterId,
          parentFolderId: reportFolderId || uploadFolderId || currentFolder?.$id,
          isClientVisible: uploadIsClientVisible,
          isStaffVisible: uploadIsStaffVisible,
          staffList: uploadStaffList,
          clientList: uploadClientList
        }),
      });

      if (!response.ok) throw new Error('Failed to register document');

      showToast(reportFolderId ? `Report filed in ${reportPath?.join(' › ') || 'its activity folder'}.` : 'Document uploaded successfully!', 'success');
      if (reportFolderId) loadFolders();
      resetUploadForm();
      setShowUploadModal(false);
      loadDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to upload document', 'danger');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!folderName.trim()) {
      showToast('Please provide a folder name', 'warning');
      return;
    }

    try {
      const response = await fetch('/api/documents/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.$id,
          name: folderName,
          parentFolderId: currentFolder?.$id,
          createdBy: requesterId,
          isClientVisible: folderIsClientVisible,
          isStaffVisible: folderIsStaffVisible,
          staffList: folderStaffList,
          clientList: folderClientList
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Failed to create folder');

      showToast('Folder created successfully!', 'success');
      setFolderName('');
      setFolderIsClientVisible(false);
      setFolderIsStaffVisible(true);
      setFolderStaffList([]);
      setFolderClientList([]);
      setShowCreateFolderModal(false);
      loadFolders();
    } catch (err) {
      showToast(err.message || 'Failed to create folder', 'danger');
    }
  };

  const handleRenameDocument = async () => {
    if (!renameValue.trim()) {
      showToast('Please provide a name', 'warning');
      return;
    }

    try {
      const response = await fetch(`/api/documents/${selectedDoc.$id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId,
          title: renameValue
        }),
      });

      if (!response.ok) throw new Error('Failed to rename document');

      showToast('Document renamed successfully!', 'success');
      setShowRenameModal(false);
      loadDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to rename document', 'danger');
    }
  };

  const handleRenameFolder = async () => {
    if (!renameValue.trim()) {
      showToast('Please provide a name', 'warning');
      return;
    }

    try {
      const response = await fetch(`/api/documents/folders`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderId: selectedFolder.$id,
          requesterId,
          name: renameValue
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Failed to rename folder');

      showToast('Folder renamed successfully!', 'success');
      setShowRenameModal(false);
      loadFolders();
    } catch (err) {
      showToast(err.message || 'Failed to rename folder', 'danger');
    }
  };

  const handleUpdatePermissions = async () => {
    try {
      const endpoint = selectedDoc ? `/api/documents/${selectedDoc.$id}` : `/api/documents/folders`;
      const method = 'PATCH';
      const body = selectedDoc ? {
        requesterId,
        isClientVisible: permIsClientVisible,
        isStaffVisible: permIsStaffVisible,
        staffList: permStaffList,
        clientList: permClientList
      } : {
        folderId: selectedFolder.$id,
        requesterId,
        isClientVisible: permIsClientVisible,
        isStaffVisible: permIsStaffVisible,
        staffList: permStaffList,
        clientList: permClientList
      };

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error('Failed to update permissions');

      showToast('Permissions updated successfully!', 'success');
      setShowPermissionsModal(false);
      if (selectedDoc) {
        loadDocuments();
      } else {
        loadFolders();
      }
    } catch (err) {
      showToast(err.message || 'Failed to update permissions', 'danger');
    }
  };

  const handleReplaceDocument = async () => {
    if (!replaceFile) {
      showToast('Please select a file', 'warning');
      return;
    }

    setUploading(true);
    try {
      // 1. Upload new file to Storage
      const docId = ID.unique();
      const uploadedFile = await storage.createFile(BUCKET_DOCS, docId, replaceFile);

      // 2. Create new version via API
      const response = await fetch(`/api/documents/${selectedDoc.$id}/version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId,
          fileId: uploadedFile.$id,
          mimeType: replaceFile.type,
          sizeBytes: replaceFile.size
        }),
      });

      if (!response.ok) throw new Error('Failed to upload new version');

      showToast('Document replaced with new version!', 'success');
      setReplaceFile(null);
      setShowReplaceModal(false);
      loadDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to replace document', 'danger');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async () => {
    try {
      const response = await fetch(
        `/api/documents/${selectedDoc.$id}?requesterId=${requesterId}`,
        { method: 'DELETE' }
      );

      if (!response.ok) throw new Error('Failed to delete document');

      showToast('Document deleted successfully!', 'success');
      setShowDeleteModal(false);
      loadDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to delete document', 'danger');
    }
  };

  const handleDeleteFolder = async () => {
    try {
      const response = await fetch(
        `/api/documents/folders?folderId=${selectedFolder.$id}&requesterId=${requesterId}`,
        { method: 'DELETE' }
      );

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Failed to delete folder');

      showToast('Folder deleted successfully!', 'success');
      setShowDeleteModal(false);
      loadFolders();
    } catch (err) {
      showToast(err.message || 'Failed to delete folder', 'danger');
    }
  };

  const handleDownloadDocument = async (doc) => {
    try {
      // Get latest version
      const versions = await databases.listDocuments(
        DB_ID,
        COLLECTIONS.DOCUMENT_VERSIONS,
        [Query.equal('documentId', doc.documentId), Query.orderDesc('versionNo'), Query.limit(1)]
      );

      if (versions.documents.length > 0) {
        const latestVersion = versions.documents[0];
        const result = storage.getFileDownload(BUCKET_DOCS, latestVersion.fileId);
        const fileUrl = result.href ? result.href : result;
        window.open(fileUrl, '_blank');
      }
    } catch (err) {
      showToast('Failed to download document', 'danger');
    }
  };

  const resetUploadForm = () => {
    setUploadFile(null);
    setUploadTitle('');
    setUploadCategory('other');
    setUploadFolderId(null);
    setUploadCode('');
    setUploadIsClientVisible(false);
    setUploadIsStaffVisible(true);
    setUploadStaffList([]);
    setUploadClientList([]);
  };

  const openUploadModal = () => {
    resetUploadForm();
    setShowUploadModal(true);
  };

  const openCreateFolderModal = () => {
    setFolderName('');
    setFolderIsClientVisible(false);
    setFolderIsStaffVisible(true);
    setFolderStaffList([]);
    setFolderClientList([]);
    setShowCreateFolderModal(true);
  };

  const openRenameDocModal = (doc) => {
    setSelectedDoc(doc);
    setRenameValue(doc.title);
    setSelectedFolder(null);
    setShowRenameModal(true);
  };

  const openRenameFolderModal = (folder) => {
    setSelectedFolder(folder);
    setRenameValue(folder.name);
    setSelectedDoc(null);
    setShowRenameModal(true);
  };

  const openPermissionsModal = (item) => {
    // Check if it's a document or folder
    if (item.title) {
      // It's a document
      setSelectedDoc(item);
      setSelectedFolder(null);
    } else {
      // It's a folder
      setSelectedFolder(item);
      setSelectedDoc(null);
    }
    setPermIsClientVisible(item.isClientVisible || false);
    setPermIsStaffVisible(item.isStaffVisible !== undefined ? item.isStaffVisible : true);
    setPermStaffList(item.staffList || []);
    setPermClientList(item.clientList || []);
    setShowPermissionsModal(true);
  };

  const openReplaceModal = (doc) => {
    setSelectedDoc(doc);
    setReplaceFile(null);
    setShowReplaceModal(true);
  };

  const openDeleteDocModal = (doc) => {
    setSelectedDoc(doc);
    setSelectedFolder(null);
    setShowDeleteModal(true);
  };

  const openDeleteFolderModal = (folder) => {
    setSelectedFolder(folder);
    setSelectedDoc(null);
    setShowDeleteModal(true);
  };

  const openPreviewModal = (doc) => {
    setSelectedDoc(doc);
    setShowPreviewModal(true);
  };

  const openHistoryModal = (doc) => {
    setSelectedDoc(doc);
    setShowHistoryModal(true);
  };

  const canManageItem = (item) => {
    if (user?.isAdmin) return true;
    if (canManage) return true;
    if (item.uploaderId === requesterId) return true;
    if (item.createdBy === requesterId) return true;
    return false;
  };

  const getFolderPath = () => {
    if (!currentFolder) return [];
    const path = [];
    let folder = currentFolder;

    while (folder) {
      path.unshift(folder);
      if (folder.parentFolderId) {
        folder = folders.find(f => f.$id === folder.parentFolderId);
      } else {
        folder = null;
      }
    }

    return path;
  };

  const getSubfolders = () => {
    return folders.filter(f => f.parentFolderId === (currentFolder?.$id || null));
  };

  const filteredDocuments = documents
    .filter(doc => doc.title.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      switch (sortOption) {
        case 'name_asc': return a.title.localeCompare(b.title);
        case 'name_desc': return b.title.localeCompare(a.title);
        case 'date_asc': return new Date(a.$createdAt) - new Date(b.$createdAt);
        case 'date_desc': return new Date(b.$createdAt) - new Date(a.$createdAt);
        case 'size_desc':
          // We'll need size on the doc object. If not present (it's in version), fall back to date.
          return (b.currentVersion?.sizeBytes || 0) - (a.currentVersion?.sizeBytes || 0);
        default: return 0;
      }
    });

  const getFileIcon = (fileName) => {
    const extension = fileName.split('.').pop()?.toLowerCase();
    const iconMap = {
      pdf: 'bi-file-earmark-pdf',
      doc: 'bi-file-earmark-word',
      docx: 'bi-file-earmark-word',
      xls: 'bi-file-earmark-excel',
      xlsx: 'bi-file-earmark-excel',
      ppt: 'bi-file-earmark-ppt',
      pptx: 'bi-file-earmark-ppt',
      jpg: 'bi-file-earmark-image',
      jpeg: 'bi-file-earmark-image',
      png: 'bi-file-earmark-image',
      gif: 'bi-file-earmark-image',
      zip: 'bi-file-earmark-zip',
      rar: 'bi-file-earmark-zip',
      txt: 'bi-file-earmark-text',
    };
    return iconMap[extension] || 'bi-file-earmark';
  };

  const getFileIconColor = (fileName) => {
    const extension = fileName.split('.').pop()?.toLowerCase();
    const colorMap = {
      pdf: '#dc3545',
      doc: '#054653',
      docx: '#054653',
      xls: '#198754',
      xlsx: '#198754',
      ppt: '#f59e0b',
      pptx: '#f59e0b',
      jpg: '#a855f7',
      jpeg: '#a855f7',
      png: '#a855f7',
      gif: '#a855f7',
      zip: '#6c757d',
      rar: '#6c757d',
    };
    return colorMap[extension] || '#64748b';
  };

  const getCategoryColor = (category) => {
    const colors = {
      contract: 'danger',
      spec: 'primary',
      design: 'info',
      report: 'success',
      invoice: 'warning',
      other: 'secondary',
    };
    return colors[category] || 'secondary';
  };

  return (
    <div
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      style={{ position: 'relative', minHeight: '400px' }}
    >
      {/* Drag Overlay */}
      {dragActive && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(53, 124, 157, 0.1)',
          border: '2px dashed #054653',
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '12px',
          pointerEvents: 'none'
        }}>
          <div className="text-center p-4 bg-white rounded-3 shadow">
            <i className="bi bi-cloud-upload" style={{ fontSize: '3rem', color: '#054653' }}></i>
            <h5 className="mt-2 text-primary">Drop files to upload</h5>
          </div>
        </div>
      )}
      {/* Header with Actions */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3 mb-4">
        <div>
          <h5 className="mb-1">Documents & Files</h5>
          <p className="text-muted small mb-0">
            Manage project documents organized in folders
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          {canUpload && (
            <Button
              variant=""
              size="sm"
              onClick={openCreateFolderModal}
              style={{
                backgroundColor: 'white',
                border: '2px solid #054653',
                color: '#054653',
                borderRadius: '8px',
                padding: '0.5rem 1rem',
                fontSize: '0.875rem',
                fontWeight: '600'
              }}
            >
              <i className="bi bi-folder-plus me-2"></i>
              New Folder
            </Button>
          )}

          {canUpload && (
            <Button
              variant=""
              size="sm"
              onClick={openUploadModal}
              disabled={uploading}
              style={{
                backgroundColor: '#054653',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                padding: '0.5rem 1rem',
                fontSize: '0.875rem',
                fontWeight: '600'
              }}
            >
              {uploading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                  Uploading...
                </>
              ) : (
                <>
                  <i className="bi bi-cloud-upload me-2"></i>
                  Upload Document
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Breadcrumb Navigation */}
      {currentFolder && (
        <div className="mb-3">
          <Breadcrumb>
            <Breadcrumb.Item onClick={() => setCurrentFolder(null)} style={{ cursor: 'pointer' }}>
              <i className="bi bi-house-door me-1"></i>
              Root
            </Breadcrumb.Item>
            {getFolderPath().map((folder, idx) => (
              <Breadcrumb.Item
                key={folder.$id}
                active={idx === getFolderPath().length - 1}
                onClick={() => idx < getFolderPath().length - 1 && setCurrentFolder(folder)}
                style={{ cursor: idx < getFolderPath().length - 1 ? 'pointer' : 'default' }}
              >
                {folder.name}
              </Breadcrumb.Item>
            ))}
          </Breadcrumb>
        </div>
      )}

      {/* Search and View Toggle */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-stretch align-items-md-center gap-2 mb-3">
        <InputGroup style={{ maxWidth: '350px' }}>
          <InputGroup.Text style={{ backgroundColor: 'white', borderColor: '#e2e8f0' }}>
            <i className="bi bi-search" style={{ color: '#64748b' }}></i>
          </InputGroup.Text>
          <Form.Control
            type="text"
            placeholder="Search documents..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ borderColor: '#e2e8f0', boxShadow: 'none' }}
          />
        </InputGroup>

        <div className="btn-group" role="group">
          <Dropdown>
            <Dropdown.Toggle variant="outline-secondary" size="sm" id="dropdown-sort" style={{ borderRadius: '6px 0 0 6px' }}>
              <i className="bi bi-sort-down"></i>
            </Dropdown.Toggle>
            <Dropdown.Menu>
              <Dropdown.Item onClick={() => setSortOption('date_desc')} active={sortOption === 'date_desc'}>Date (Newest)</Dropdown.Item>
              <Dropdown.Item onClick={() => setSortOption('date_asc')} active={sortOption === 'date_asc'}>Date (Oldest)</Dropdown.Item>
              <Dropdown.Item onClick={() => setSortOption('name_asc')} active={sortOption === 'name_asc'}>Name (A-Z)</Dropdown.Item>
              <Dropdown.Item onClick={() => setSortOption('name_desc')} active={sortOption === 'name_desc'}>Name (Z-A)</Dropdown.Item>
              <Dropdown.Item onClick={() => setSortOption('size_desc')} active={sortOption === 'size_desc'}>Size</Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
          <Button
            variant={viewMode === 'grid' ? 'primary' : 'outline-secondary'}
            size="sm"
            onClick={() => setViewMode('grid')}
            style={{ borderRadius: '0' }}
          >
            <i className="bi bi-grid-3x3-gap"></i>
          </Button>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'outline-secondary'}
            size="sm"
            onClick={() => setViewMode('list')}
            style={{ borderRadius: '0 6px 6px 0' }}
          >
            <i className="bi bi-list-ul"></i>
          </Button>
        </div>
      </div>

      {/* Folders */}
      {getSubfolders().length > 0 && (
        <div className="mb-4">
          <h6 className="mb-3 text-muted">
            <i className="bi bi-folder2 me-2"></i>
            Folders
          </h6>
          <Row className="g-3">
            {getSubfolders().map(folder => (
              <Col key={folder.$id} xs={6} md={4} lg={3}>
                <Card
                  className="border-0 shadow-sm"
                  style={{
                    borderRadius: '12px',
                    transition: 'all 0.2s ease',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 8px 16px rgba(0, 0, 0, 0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '';
                  }}
                >
                  <Card.Body className="p-3">
                    <div className="d-flex justify-content-between align-items-start">
                      <div
                        className="flex-grow-1"
                        onClick={() => setCurrentFolder(folder)}
                        style={{ cursor: 'pointer' }}
                      >
                        <i
                          className="bi bi-folder-fill"
                          style={{ fontSize: '2rem', color: '#f59e0b' }}
                        ></i>
                        <h6 className="mt-2 mb-0 text-truncate" style={{ fontSize: '0.875rem' }}>
                          {folder.name}
                        </h6>
                      </div>

                      {canManageItem(folder) && (
                        <Dropdown align="end">
                          <Dropdown.Toggle
                            variant="link"
                            size="sm"
                            className="text-secondary p-0"
                            style={{ border: 'none', boxShadow: 'none' }}
                          >
                            <i className="bi bi-three-dots-vertical"></i>
                          </Dropdown.Toggle>

                          <Dropdown.Menu>
                            <Dropdown.Item onClick={() => openRenameFolderModal(folder)}>
                              <i className="bi bi-pencil me-2"></i>
                              Rename
                            </Dropdown.Item>
                            <Dropdown.Item onClick={() => openPermissionsModal(folder)}>
                              <i className="bi bi-shield-lock me-2"></i>
                              Permissions
                            </Dropdown.Item>
                            <Dropdown.Divider />
                            <Dropdown.Item
                              onClick={() => openDeleteFolderModal(folder)}
                              className="text-danger"
                            >
                              <i className="bi bi-trash me-2"></i>
                              Delete
                            </Dropdown.Item>
                          </Dropdown.Menu>
                        </Dropdown>
                      )}
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </div>
      )}

      {/* Documents */}
      <div>
        <h6 className="mb-3 text-muted">
          <i className="bi bi-file-earmark-text me-2"></i>
          Documents {filteredDocuments.length > 0 && `(${filteredDocuments.length})`}
        </h6>

        {loading ? (
          <div className="text-center py-5">
            <Spinner animation="border" variant="primary" />
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="text-center py-5">
            <div className="mb-3">
              <i className="bi bi-file-earmark-text" style={{ fontSize: '4rem', opacity: 0.3 }}></i>
            </div>
            <h5>{searchTerm ? 'No documents found' : 'No Documents Yet'}</h5>
            <p className="text-muted mb-3">
              {searchTerm
                ? 'Try adjusting your search criteria'
                : 'Upload your first document to get started'}
            </p>
            {!searchTerm && (
              <Button variant="primary" size="sm" onClick={openUploadModal}>
                <i className="bi bi-cloud-upload me-2"></i>
                Upload Document
              </Button>
            )}
          </div>
        ) : (
          <Row className="g-3">
            {filteredDocuments.map(doc => (
              <Col key={doc.$id} xs={12} md={viewMode === 'grid' ? 6 : 12} lg={viewMode === 'grid' ? 4 : 12}>
                <Card
                  className="border-0 shadow-sm h-100"
                  style={{
                    borderRadius: '12px',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 8px 16px rgba(0, 0, 0, 0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '';
                  }}
                >
                  <Card.Body className="p-3">
                    <div className="d-flex align-items-start gap-3">
                      <div
                        className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                        style={{
                          width: '56px',
                          height: '56px',
                          backgroundColor: '#f8fafc',
                          cursor: 'pointer'
                        }}
                        onClick={() => openPreviewModal(doc)}
                      >
                        <i
                          className={getFileIcon(doc.title)}
                          style={{
                            fontSize: '2rem',
                            color: getFileIconColor(doc.title)
                          }}
                        ></i>
                      </div>

                      <div className="flex-grow-1 overflow-hidden">
                        <h6
                          className="mb-1 fw-bold text-truncate"
                          style={{ color: '#1e293b', cursor: 'pointer' }}
                          onClick={() => openPreviewModal(doc)}
                        >
                          {doc.title}
                        </h6>
                        <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                          <Badge
                            bg={getCategoryColor(doc.category)}
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: '600',
                              padding: '0.25rem 0.5rem',
                              borderRadius: '4px'
                            }}
                          >
                            {doc.category}
                          </Badge>
                          <Badge
                            bg="light"
                            text="dark"
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: '600',
                              padding: '0.25rem 0.5rem',
                              borderRadius: '4px'
                            }}
                          >
                            v{doc.currentVersion}
                          </Badge>
                          {doc.isClientVisible && (
                            <Badge bg="info" style={{ fontSize: '0.65rem' }}>
                              <i className="bi bi-eye me-1"></i>
                              Client
                            </Badge>
                          )}
                        </div>
                        <small className="text-muted d-block" style={{ fontSize: '0.75rem' }}>
                          <i className="bi bi-clock me-1"></i>
                          {formatDateTime(doc.$createdAt)}
                        </small>
                      </div>

                      <Dropdown align="end">
                        <Dropdown.Toggle
                          variant="link"
                          size="sm"
                          className="text-secondary p-0"
                          style={{ border: 'none', boxShadow: 'none' }}
                        >
                          <i className="bi bi-three-dots-vertical"></i>
                        </Dropdown.Toggle>

                        <Dropdown.Menu>
                          <Dropdown.Item onClick={() => openPreviewModal(doc)}>
                            <i className="bi bi-eye me-2"></i>
                            Preview
                          </Dropdown.Item>
                          <Dropdown.Item onClick={() => handleDownloadDocument(doc)}>
                            <i className="bi bi-download me-2"></i>
                            Download
                          </Dropdown.Item>
                          <Dropdown.Item onClick={() => openHistoryModal(doc)}>
                            <i className="bi bi-clock-history me-2"></i>
                            History
                          </Dropdown.Item>
                          {canManageItem(doc) && (
                            <>
                              <Dropdown.Divider />
                              <Dropdown.Item onClick={() => openMoveModal(doc)}>
                                <i className="bi bi-folder-symlink me-2"></i>
                                Move
                              </Dropdown.Item>
                              <Dropdown.Item onClick={() => openRenameDocModal(doc)}>
                                <i className="bi bi-pencil me-2"></i>
                                Rename
                              </Dropdown.Item>
                              <Dropdown.Item onClick={() => openReplaceModal(doc)}>
                                <i className="bi bi-arrow-repeat me-2"></i>
                                Replace
                              </Dropdown.Item>
                              <Dropdown.Item onClick={() => openPermissionsModal(doc)}>
                                <i className="bi bi-shield-lock me-2"></i>
                                Permissions
                              </Dropdown.Item>
                              <Dropdown.Divider />
                              <Dropdown.Item
                                onClick={() => openDeleteDocModal(doc)}
                                className="text-danger"
                              >
                                <i className="bi bi-trash me-2"></i>
                                Delete
                              </Dropdown.Item>
                            </>
                          )}
                        </Dropdown.Menu>
                      </Dropdown>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </div>

      {/* Upload Document Modal */}
      <Modal show={showUploadModal} onHide={() => !uploading && setShowUploadModal(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title>Upload Document</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3">
              <Form.Label>File *</Form.Label>
              <Form.Control
                type="file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setUploadFile(file);
                  if (file && !uploadTitle) {
                    setUploadTitle(file.name);
                  }
                }}
                disabled={uploading}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Document Title *</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter document title..."
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                disabled={uploading}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Category</Form.Label>
              <Form.Select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value)}
                disabled={uploading}
              >
                <option value="other">Other</option>
                <option value="contract">Contract</option>
                <option value="spec">Specification</option>
                <option value="design">Design</option>
                <option value="report">Report</option>
                <option value="invoice">Invoice</option>
              </Form.Select>
            </Form.Group>

            {isReport && (
              <Form.Group className="mb-3" controlId="upload-report-code">
                <Form.Label>Logframe code{logframeItems.length ? ' *' : ''}</Form.Label>
                {logframeItems.length ? (
                  <>
                    <Form.Select value={uploadCode} onChange={(e) => setUploadCode(e.target.value)} disabled={uploading}>
                      <option value="">Choose the outcome, output or activity it reports on…</option>
                      {logframeItems
                        .filter((item) => ['outcome', 'output', 'activity'].includes(item.level))
                        .sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }))
                        .map((item) => (
                          <option key={item.$id || item.code} value={item.code}>{item.code} · {String(item.title || '').slice(0, 80)}</option>
                        ))}
                    </Form.Select>
                    <Form.Text className={reportPath ? 'text-success' : 'text-muted'}>
                      {reportPath
                        ? <><i className="bi bi-folder2-open me-1" />Will be filed in <b>{reportPath.join(' › ')}</b>, titled “{reportTitle(uploadCode, uploadTitle || '…')}”.</>
                        : 'Every report is filed under its logframe code, so it can always be found.'}
                    </Form.Text>
                  </>
                ) : (
                  <Form.Text className="text-muted d-block">This project has no logframe yet, so choose a folder below. Once the logframe is imported, reports are filed by code.</Form.Text>
                )}
              </Form.Group>
            )}

            <Form.Group className="mb-3" hidden={isReport && logframeItems.length > 0}>
              <Form.Label>Folder</Form.Label>
              <Form.Select
                value={uploadFolderId || ''}
                onChange={(e) => setUploadFolderId(e.target.value || null)}
                disabled={uploading}
              >
                <option value="">
                  {currentFolder ? `Current Folder (${currentFolder.name})` : 'Root (No Folder)'}
                </option>
                {folders.map(folder => (
                  <option key={folder.$id} value={folder.$id}>
                    {folder.name}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>

            <div className="border rounded p-3 mb-3" style={{ backgroundColor: '#f8fafc' }}>
              <h6 className="mb-3">Visibility Settings</h6>

              <Form.Check
                type="checkbox"
                id="upload-staff-visible"
                label="Visible to staff"
                checked={uploadIsStaffVisible}
                onChange={(e) => setUploadIsStaffVisible(e.target.checked)}
                disabled={uploading}
                className="mb-3"
              />

              {uploadIsStaffVisible && (
                <div className="ms-4 mb-3">
                  <Form.Label className="small text-muted">
                    Select specific staff (leave empty for all staff)
                  </Form.Label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #dee2e6', borderRadius: '4px', padding: '8px' }}>
                    {staffMembers.length === 0 ? (
                      <small className="text-muted">No staff members found</small>
                    ) : (
                      staffMembers.map(member => (
                        <Form.Check
                          key={member.accountId}
                          type="checkbox"
                          id={`upload-staff-${member.accountId}`}
                          label={`${member.firstName} ${member.lastName}`}
                          checked={uploadStaffList.includes(member.accountId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setUploadStaffList([...uploadStaffList, member.accountId]);
                            } else {
                              setUploadStaffList(uploadStaffList.filter(id => id !== member.accountId));
                            }
                          }}
                          disabled={uploading}
                          className="mb-1"
                        />
                      ))
                    )}
                  </div>
                </div>
              )}

              <Form.Check
                type="checkbox"
                id="upload-client-visible"
                label="Visible to clients"
                checked={uploadIsClientVisible}
                onChange={(e) => setUploadIsClientVisible(e.target.checked)}
                disabled={uploading}
                className="mb-3"
              />

              {uploadIsClientVisible && (
                <div className="ms-4">
                  <Form.Label className="small text-muted">
                    Select specific clients (leave empty for all clients)
                  </Form.Label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #dee2e6', borderRadius: '4px', padding: '8px' }}>
                    {clients.length === 0 ? (
                      <small className="text-muted">No clients found</small>
                    ) : (
                      clients.map(client => (
                        <Form.Check
                          key={client.accountId}
                          type="checkbox"
                          id={`upload-client-${client.accountId}`}
                          label={`${client.firstName} ${client.lastName}`}
                          checked={uploadClientList.includes(client.accountId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setUploadClientList([...uploadClientList, client.accountId]);
                            } else {
                              setUploadClientList(uploadClientList.filter(id => id !== client.accountId));
                            }
                          }}
                          disabled={uploading}
                          className="mb-1"
                        />
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowUploadModal(false)} disabled={uploading}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleUploadDocument} disabled={uploading || !uploadFile || !uploadTitle.trim()}>
            {uploading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                Uploading...
              </>
            ) : (
              <>
                <i className="bi bi-cloud-upload me-2"></i>
                Upload
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Create Folder Modal */}
      <Modal show={showCreateFolderModal} onHide={() => setShowCreateFolderModal(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title>Create Folder</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3">
              <Form.Label>Folder Name *</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter folder name..."
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                autoFocus
              />
              {currentFolder && (
                <Form.Text className="text-muted">
                  This folder will be created inside &quot;{currentFolder.name}&quot;
                </Form.Text>
              )}
            </Form.Group>

            <div className="border rounded p-3 mb-3" style={{ backgroundColor: '#f8fafc' }}>
              <h6 className="mb-3">Visibility Settings</h6>

              <Form.Check
                type="checkbox"
                id="folder-staff-visible"
                label="Visible to staff"
                checked={folderIsStaffVisible}
                onChange={(e) => setFolderIsStaffVisible(e.target.checked)}
                className="mb-3"
              />

              {folderIsStaffVisible && (
                <div className="ms-4 mb-3">
                  <Form.Label className="small text-muted">
                    Select specific staff (leave empty for all staff)
                  </Form.Label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #dee2e6', borderRadius: '4px', padding: '8px' }}>
                    {staffMembers.length === 0 ? (
                      <small className="text-muted">No staff members found</small>
                    ) : (
                      staffMembers.map(member => (
                        <Form.Check
                          key={member.accountId}
                          type="checkbox"
                          id={`folder-staff-${member.accountId}`}
                          label={`${member.firstName} ${member.lastName}`}
                          checked={folderStaffList.includes(member.accountId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFolderStaffList([...folderStaffList, member.accountId]);
                            } else {
                              setFolderStaffList(folderStaffList.filter(id => id !== member.accountId));
                            }
                          }}
                          className="mb-1"
                        />
                      ))
                    )}
                  </div>
                </div>
              )}

              <Form.Check
                type="checkbox"
                id="folder-client-visible"
                label="Visible to clients"
                checked={folderIsClientVisible}
                onChange={(e) => setFolderIsClientVisible(e.target.checked)}
                className="mb-3"
              />

              {folderIsClientVisible && (
                <div className="ms-4">
                  <Form.Label className="small text-muted">
                    Select specific clients (leave empty for all clients)
                  </Form.Label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #dee2e6', borderRadius: '4px', padding: '8px' }}>
                    {clients.length === 0 ? (
                      <small className="text-muted">No clients found</small>
                    ) : (
                      clients.map(client => (
                        <Form.Check
                          key={client.accountId}
                          type="checkbox"
                          id={`folder-client-${client.accountId}`}
                          label={`${client.firstName} ${client.lastName}`}
                          checked={folderClientList.includes(client.accountId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFolderClientList([...folderClientList, client.accountId]);
                            } else {
                              setFolderClientList(folderClientList.filter(id => id !== client.accountId));
                            }
                          }}
                          className="mb-1"
                        />
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowCreateFolderModal(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleCreateFolder} disabled={!folderName.trim()}>
            <i className="bi bi-folder-plus me-2"></i>
            Create
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Rename Modal (for both documents and folders) */}
      <Modal show={showRenameModal} onHide={() => setShowRenameModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Rename {selectedDoc ? 'Document' : 'Folder'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group>
              <Form.Label>New Name *</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter new name..."
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                autoFocus
              />
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowRenameModal(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={selectedDoc ? handleRenameDocument : handleRenameFolder}
            disabled={!renameValue.trim()}
          >
            <i className="bi bi-pencil me-2"></i>
            Rename
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Permissions Modal */}
      <Modal show={showPermissionsModal} onHide={() => setShowPermissionsModal(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title>{selectedDoc ? 'Document' : 'Folder'} Permissions</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="text-muted mb-3">
            Control who can view this {selectedDoc ? 'document' : 'folder'}
          </p>
          <Form>
            <div className="border rounded p-3" style={{ backgroundColor: '#f8fafc' }}>
              <Form.Check
                type="checkbox"
                id="perm-staff-visible"
                label="Visible to staff"
                checked={permIsStaffVisible}
                onChange={(e) => setPermIsStaffVisible(e.target.checked)}
                className="mb-3"
              />

              {permIsStaffVisible && (
                <div className="ms-4 mb-3">
                  <Form.Label className="small text-muted">
                    Select specific staff (leave empty for all staff)
                  </Form.Label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #dee2e6', borderRadius: '4px', padding: '8px' }}>
                    {staffMembers.length === 0 ? (
                      <small className="text-muted">No staff members found</small>
                    ) : (
                      staffMembers.map(member => (
                        <Form.Check
                          key={member.accountId}
                          type="checkbox"
                          id={`perm-staff-${member.accountId}`}
                          label={`${member.firstName} ${member.lastName}`}
                          checked={permStaffList.includes(member.accountId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPermStaffList([...permStaffList, member.accountId]);
                            } else {
                              setPermStaffList(permStaffList.filter(id => id !== member.accountId));
                            }
                          }}
                          className="mb-1"
                        />
                      ))
                    )}
                  </div>
                </div>
              )}

              <Form.Check
                type="checkbox"
                id="perm-client-visible"
                label="Visible to clients"
                checked={permIsClientVisible}
                onChange={(e) => setPermIsClientVisible(e.target.checked)}
                className="mb-3"
              />

              {permIsClientVisible && (
                <div className="ms-4">
                  <Form.Label className="small text-muted">
                    Select specific clients (leave empty for all clients)
                  </Form.Label>
                  <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #dee2e6', borderRadius: '4px', padding: '8px' }}>
                    {clients.length === 0 ? (
                      <small className="text-muted">No clients found</small>
                    ) : (
                      clients.map(client => (
                        <Form.Check
                          key={client.accountId}
                          type="checkbox"
                          id={`perm-client-${client.accountId}`}
                          label={`${client.firstName} ${client.lastName}`}
                          checked={permClientList.includes(client.accountId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPermClientList([...permClientList, client.accountId]);
                            } else {
                              setPermClientList(permClientList.filter(id => id !== client.accountId));
                            }
                          }}
                          className="mb-1"
                        />
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowPermissionsModal(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleUpdatePermissions}>
            <i className="bi bi-shield-lock me-2"></i>
            Update Permissions
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Replace Document Modal */}
      <Modal show={showReplaceModal} onHide={() => !uploading && setShowReplaceModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Replace Document</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="text-muted mb-3">
            Upload a new version of &quot;{selectedDoc?.title}&quot;. The old version will be kept in version history.
          </p>
          <Form>
            <Form.Group>
              <Form.Label>Select New File *</Form.Label>
              <Form.Control
                type="file"
                onChange={(e) => setReplaceFile(e.target.files?.[0])}
                disabled={uploading}
              />
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowReplaceModal(false)} disabled={uploading}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleReplaceDocument} disabled={uploading || !replaceFile}>
            {uploading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                Uploading...
              </>
            ) : (
              <>
                <i className="bi bi-arrow-repeat me-2"></i>
                Replace
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Delete Confirmation Modal (for both documents and folders) */}
      <Modal show={showDeleteModal} onHide={() => setShowDeleteModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="text-danger">
            Delete {selectedDoc ? 'Document' : 'Folder'}?
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedDoc ? (
            <>
              <p>
                Are you sure you want to delete <strong>&quot;{selectedDoc?.title}&quot;</strong>?
              </p>
              <div className="alert alert-warning">
                <i className="bi bi-exclamation-triangle me-2"></i>
                This will permanently delete the document and all its versions. This action cannot be undone.
              </div>
            </>
          ) : (
            <>
              <p>
                Are you sure you want to delete the folder <strong>&quot;{selectedFolder?.name}&quot;</strong>?
              </p>
              <div className="alert alert-warning">
                <i className="bi bi-exclamation-triangle me-2"></i>
                The folder must be empty (no documents or subfolders) to be deleted.
              </div>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowDeleteModal(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={selectedDoc ? handleDeleteDocument : handleDeleteFolder}
          >
            <i className="bi bi-trash me-2"></i>
            Delete
          </Button>
        </Modal.Footer>
      </Modal>


      {/* New Modals */}
      <DocumentPreviewModal
        show={showPreviewModal}
        onHide={() => setShowPreviewModal(false)}
        document={selectedDoc}
      />

      <DocumentHistoryModal
        show={showHistoryModal}
        onHide={() => setShowHistoryModal(false)}
        document={selectedDoc}
      />

      <DocumentMoveModal
        show={showMoveModal}
        onHide={() => setShowMoveModal(false)}
        item={moveItem}
        folders={folders}
        onMove={handleMoveItem}
      />
    </div >
  );
}
